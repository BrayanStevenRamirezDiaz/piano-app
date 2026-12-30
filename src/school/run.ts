/** Una pasada por una lección: recibe teclas y pedal y dice qué falta. Sin pantalla. */
import type { Lesson } from './lessons';
import { classifyChange, judgePulse, LATE_LIMIT, PULSE, REPRESS_LIMIT, EARLY_TOLERANCE, type PedalMove } from './pedal';

export type Mode = 'try' | 'test';
export interface Feedback {
  ok: boolean;
  text: string;
}
/** Tramo en que conviene tener el pie abajo, para la franja del pedal. */
export interface Window {
  from: number;
  to: number;
}

type Fault = 'early' | 'late' | 'none' | 'released' | 'before' | 'wrong';

const GOOD: Feedback = { ok: true, text: 'Bien' };
const FAULTS: Record<Fault, { said: string; tip: string }> = {
  early: { said: 'Muy pronto: quedó un hueco', tip: 'Levantaste el pie antes de tiempo. Primero toca y justo después levanta.' },
  late: { said: 'Muy tarde: se mezcló', tip: 'Tardaste en levantar el pie. Súbelo apenas suene la nota.' },
  none: { said: 'No cambiaste el pedal', tip: 'Después de cada nota, sube el pie y vuelve a pisar.' },
  released: { said: 'Soltaste la tecla antes de pisar', tip: 'Deja la tecla abajo hasta que el pie ya esté pisando.' },
  before: { said: 'Pisaste antes de tocar', tip: 'Primero la tecla, después el pie.' },
  wrong: { said: 'Esa no es. Busca la tecla pintada', tip: 'Mira la tecla pintada antes de tocar.' },
};
const PULSE_TIPS = {
  fast: 'Vas muy rápido. Cuenta "uno, dos" sin prisa.',
  slow: 'Vas muy lento. Pisa cada dos segundos, más o menos.',
  uneven: 'El ritmo sale desparejo. Cuenta en voz alta mientras pisas.',
  few: 'Pisa varias veces seguidas.',
};
/** Segundos en que deben entrar todas las teclas de un acorde. */
const CHORD_SPAN = 1.5;
/** Parte de aciertos con la que se supera una lección con teclas. */
const PASS = 0.75;

export type Run = ReturnType<typeof createRun>;

export function createRun(lesson: Lesson, mode: Mode) {
  const { kind, steps } = lesson;
  const feet = kind === 'meet' || kind === 'pulse';
  // En "el cambio" el primer paso solo prepara: no se mide.
  const total = feet ? lesson.reps[mode] : steps.length - (kind === 'change' ? 1 : 0);
  const faults: Fault[] = [];
  const presses: number[] = [];
  let count = 0;
  let good = 0;
  let index = 0;
  let feedback: Feedback | null = null;
  let pedalDown = false;
  let pedalAt = -Infinity;
  /** Teclas del paso que ya se tocaron, y cuándo. */
  const played = new Map<number, number>();
  /** hold: la tecla que se está sosteniendo. */
  let holding: { midi: number; at: number } | null = null;
  /** change: el cambio que se está mirando. */
  let judging: number | null = null;
  let moves: PedalMove[] = [];

  const score = (fault: Fault | null) => {
    count++;
    if (fault) faults.push(fault);
    else good++;
    feedback = fault ? { ok: false, text: FAULTS[fault].said } : GOOD;
  };

  const complete = () => count >= total && !holding && judging === null;

  /** Cierra el cambio que se estaba mirando. */
  function settle() {
    if (judging === null) return;
    const change = classifyChange(judging, moves);
    judging = null;
    moves = [];
    score(change === 'good' ? null : change);
  }

  /** change: el primer paso termina con las teclas tocadas y el pie abajo. */
  function prepared() {
    if (kind !== 'change' || index !== 0 || played.size < steps[0].length || !pedalDown) return;
    index = 1;
    played.clear();
    moves = [];
    feedback = { ok: true, text: 'Listo. Ahora cambia en cada nota' };
  }

  const pending = () => (complete() || index >= steps.length ? [] : steps[index].filter((midi) => !played.has(midi)));

  return {
    lesson,
    mode,
    total,
    pending,
    get count() {
      return count;
    },
    /** Paso por el que va. */
    get index() {
      return index;
    },
    get feedback() {
      return feedback;
    },
    get done() {
      return complete();
    },
    /** Ya salió algún cambio de pedal limpio. */
    get changed() {
      return kind === 'change' && good > 0;
    },
    /** Qué hacer ahora, en pocas palabras. */
    get prompt(): string {
      if (complete()) return '¡Terminaste!';
      if (kind === 'meet') return pedalDown ? 'Ahora suelta' : 'Pisa el pedal';
      if (kind === 'pulse') return pedalDown ? 'Suelta suave' : 'Pisa suave';
      if (kind === 'hold') {
        if (holding) return pedalDown ? 'Ahora suelta la tecla' : 'Pisa el pedal, sin soltar';
        return pedalDown ? 'Suelta el pedal' : 'Toca la tecla pintada y no la sueltes';
      }
      if (index === 0) return played.size < steps[0].length ? 'Toca las teclas pintadas' : 'Ahora pisa el pedal';
      return judging === null ? 'Toca lo pintado y cambia el pedal' : 'Sube el pie y vuelve a pisar';
    },

    noteOn(midi: number, at: number) {
      if (feet || complete() || holding || index >= steps.length) return;
      if (!steps[index].includes(midi)) {
        feedback = { ok: false, text: FAULTS.wrong.said };
        return;
      }
      played.set(midi, at);
      for (const [other, when] of played) if (at - when > CHORD_SPAN) played.delete(other);
      if (played.size < steps[index].length) return;
      if (kind === 'hold') {
        holding = { midi, at };
        feedback = null;
        return;
      }
      if (index === 0) return prepared();
      settle();
      judging = at;
      feedback = null;
      index++;
      played.clear();
    },

    noteOff(midi: number, _at?: number) {
      if (holding?.midi !== midi) return;
      const noteAt = holding.at;
      holding = null;
      played.clear();
      index++;
      score(!pedalDown ? 'released' : pedalAt < noteAt - EARLY_TOLERANCE ? 'before' : null);
    },

    pedal(down: boolean, at: number) {
      if (down === pedalDown) return;
      pedalDown = down;
      if (down) pedalAt = at;
      if (complete()) return;
      if (kind === 'meet') {
        if (!down) score(null);
      } else if (kind === 'pulse') {
        if (down) {
          presses.push(at);
          const last = judgePulse(presses.slice(-2));
          feedback = last === 'fast' || last === 'slow' ? { ok: false, text: last === 'fast' ? 'Más despacio' : 'Un poco más rápido' } : GOOD;
        } else if (presses.length) count++;
      } else if (kind === 'change') {
        moves.push({ at, down });
        if (judging !== null && classifyChange(judging, moves) === 'good') settle();
        else prepared();
      }
    },

    /** Da por perdido un cambio que ya no puede salir bien. */
    tick(at: number) {
      if (judging !== null && at > judging + LATE_LIMIT + REPRESS_LIMIT) settle();
    },

    /** Cuándo conviene tener el pie abajo. */
    guide(now: number): Window[] {
      if (kind === 'pulse') {
        const start = presses[0];
        if (start === undefined) return [];
        const first = Math.max(0, Math.floor((now - start) / PULSE) - 2);
        return Array.from({ length: 5 }, (_, i) => {
          const from = start + (first + i) * PULSE;
          return { from, to: from + PULSE / 2 };
        });
      }
      if (kind === 'hold' && holding) return [{ from: holding.at + 0.3, to: now + 3 }];
      // En el cambio: abajo hasta la nota y otra vez poco después.
      if (kind === 'change' && judging !== null) {
        return [
          { from: judging - 3, to: judging },
          { from: judging + LATE_LIMIT, to: judging + 4 },
        ];
      }
      // Entre una nota y otra, el pie se queda abajo.
      if (kind === 'change' && index > 0 && !complete()) return [{ from: now - 3, to: now + 3 }];
      return [];
    },

    result() {
      const pulse = kind === 'pulse' ? judgePulse(presses) : 'good';
      const hits = kind === 'pulse' ? (pulse === 'good' ? total : 0) : good;
      const passed = complete() && (kind === 'pulse' ? pulse === 'good' : hits >= Math.ceil(total * (feet ? 1 : PASS)));
      // Un solo consejo: el del fallo que más se repitió.
      const worst = [...faults].sort((a, b) => faults.filter((f) => f === b).length - faults.filter((f) => f === a).length)[0];
      const tip =
        pulse !== 'good'
          ? PULSE_TIPS[pulse]
          : worst
            ? FAULTS[worst].tip
            : '¡Muy bien! Sigue así, con el pie suave y el talón en el suelo.';
      return { passed, good: hits, total, tip };
    },
  };
}
