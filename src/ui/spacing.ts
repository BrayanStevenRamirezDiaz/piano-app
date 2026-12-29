/** Dónde va cada barra que cae. Es cálculo puro: no dibuja nada. */
import { isBlackKey } from '../midi/notes';
import type { Practice } from '../practice/engine';
import { onKeyboard, type Hand, type Note } from '../songs/model';

/** Segundos de canción visibles sobre la línea, cuando las notas van holgadas. */
const LOOKAHEAD = 3;
export const LINE = 2;
/** Alto mínimo de una barra, para que quepa el nombre. */
const MIN_HEIGHT = 20;
/** Hueco mínimo entre dos barras de la misma tecla. */
const GAP = 6;
/** Distancia mínima entre dos pasos. */
const MIN_STEP = MIN_HEIGHT + GAP;

export interface Bar {
  note: Note;
  midi: number;
  hand: Hand;
  /** False si la nota no se pide: es de la otra mano o está fuera del tramo. */
  required: boolean;
  state: 'ahora' | 'viene' | 'tocada';
  /** Borde de arriba y alto, en píxeles del carril. */
  y: number;
  h: number;
}

/** Una barra antes de moverla: sus bordes se miden en píxeles desde el segundo 0, hacia arriba. */
interface Placed {
  note: Note;
  step: number | undefined;
  low: number;
  high: number;
}

/**
 * Convierte segundos en píxeles. Entre paso y paso es proporcional al tiempo,
 * pero nunca menos de `MIN_STEP`; dentro de cada tramo avanza parejo.
 */
function scale(times: number[], perSecond: number): (time: number) => number {
  const at: number[] = [];
  times.forEach((time, i) => {
    at.push(i ? at[i - 1] + Math.max((time - times[i - 1]) * perSecond, MIN_STEP) : time * perSecond);
  });

  return (time) => {
    // Último paso que empieza en `time` o antes.
    let low = 0;
    let high = times.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (times[middle] <= time) low = middle + 1;
      else high = middle;
    }
    const i = Math.max(0, low - 1);
    // Antes del primer paso y después del último no hay nada que separar.
    if (low === 0 || low === times.length) return (at[i] ?? 0) + (time - (times[i] ?? 0)) * perSecond;
    return at[i] + ((time - times[i]) / (times[i + 1] - times[i])) * (at[i + 1] - at[i]);
  };
}

function place(practice: Practice, position: (time: number) => number): Placed[] {
  const times = practice.stepTimes;
  const keys = new Map<number, Placed[]>();
  const notes = practice.song.notes.filter((n) => onKeyboard(n.midi)).sort((a, b) => a.start - b.start);
  // Primero las que se piden: son las que mandan cuando dos barras no caben.
  for (const asked of [true, false]) {
    for (const note of notes) {
      const step = practice.stepOf(note);
      if ((step !== undefined) !== asked) continue;
      // Las notas de un acorde salen todas a la altura de su paso.
      const from = position(step === undefined ? note.start : times[step]);
      const bar = { note, step, low: from + LINE, high: position(note.start + note.duration) };
      const key = keys.get(note.midi) ?? [];
      keys.set(note.midi, key);
      // La misma tecla en el mismo sitio (las dos manos, por ejemplo) se dibuja una sola vez.
      const same = key.find((other) => Math.abs(other.low - bar.low) < MIN_STEP - 1e-6);
      if (!same) key.push(bar);
      else if (step !== undefined && same.step === step) same.high = Math.max(same.high, bar.high);
    }
  }

  for (const key of keys.values()) {
    key.sort((a, b) => a.low - b.low);
    key.forEach((bar, i) => {
      const limit = (key[i + 1]?.low ?? Infinity) - GAP;
      bar.high = Math.max(bar.low + MIN_HEIGHT, Math.min(bar.high, limit));
    });
  }
  return [...keys.values()].flat();
}

/** Orden de dibujo, de atrás hacia delante: lo que no se pide, lo tocado, lo que viene y lo de ahora. */
function depth({ midi, required, state }: Bar): number {
  const layer = !required ? 0 : { tocada: 1, viene: 2, ahora: 3 }[state];
  return layer * 2 + (isBlackKey(midi) ? 1 : 0); // las negras, encima, como en el teclado
}

export function spacing(practice: Practice, height: number) {
  const position = scale(practice.stepTimes, height / LOOKAHEAD);
  const placed = place(practice, position);

  return {
    practice,
    height,
    /** Barras que se ven ahora, en el orden en que hay que dibujarlas. */
    bars(): Bar[] {
      const now = position(practice.time);
      const current = practice.currentStep;
      const pending = new Set(practice.pending().map((t) => t.midi));
      const visible: Bar[] = [];
      for (const { note, step, low, high } of placed) {
        const y = height - (high - now);
        if (y > height || height - (low - now) < 0) continue;
        let state: Bar['state'] = 'viene';
        if (step === undefined) {
          if (note.start < practice.time) state = 'tocada';
        } else if (step === current && pending.has(note.midi)) state = 'ahora';
        else if (step <= current) state = 'tocada';
        visible.push({ note, midi: note.midi, hand: note.hand, required: step !== undefined, state, y, h: high - low });
      }
      return visible.sort((a, b) => depth(a) - depth(b));
    },
    measureLines() {
      const now = position(practice.time);
      return practice.song.measures
        .map((start, i) => ({ number: i + 1, y: height - (position(start) - now) }))
        .filter((line) => line.y >= 0 && line.y <= height);
    },
  };
}

export type Spacing = ReturnType<typeof spacing>;
