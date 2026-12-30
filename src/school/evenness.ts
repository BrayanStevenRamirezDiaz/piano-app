/** Qué tan limpia y pareja salió una vuelta de dedos. Cálculo puro. */
import type { Hand } from '../songs/model';

export interface Hit {
  /** Paso de la canción: las notas que van juntas comparten paso. */
  step: number;
  hand: Hand;
  finger: number;
  /** Segundos. */
  at: number;
  /** Fuerza de la tecla (1 a 127); null si no se puede medir. */
  velocity: number | null;
}

export interface Finger {
  hand: Hand;
  finger: number;
}

/** Teclas equivocadas que se permiten, como parte de las notas pedidas. */
export const CLEAN = 0.03;
/** Cuánto se puede apartar de lo normal el tiempo entre notas. */
export const EVEN_TIME = 0.18;
/** Variación permitida de la fuerza (desviación sobre promedio). */
export const EVEN_FORCE = 0.18;
/** Un dedo va tarde si tarda esto más que lo normal, y flojo si suena así de suave. */
export const LATE = 1.15;
export const WEAK = 0.85;
/** Se va al ritmo si cada nota tarda como mucho esto respecto del pulso. */
export const PACE = 1.25;
/** Notas mínimas para juzgar el tiempo o la fuerza, y para señalar un dedo. */
const ENOUGH = 8;
const PER_FINGER = 3;

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];

type Sample = Finger & { value: number };

/** El dedo cuyo promedio da la peor nota en `score`, si pasa del límite. */
function worst(samples: Sample[], score: (average: number) => number, limit: number): Finger | null {
  const groups = new Map<string, Sample[]>();
  for (const sample of samples) {
    const key = `${sample.hand} ${sample.finger}`;
    groups.set(key, [...(groups.get(key) ?? []), sample]);
  }
  let found: Finger | null = null;
  let top = limit;
  for (const group of groups.values()) {
    const value = score(mean(group.map((s) => s.value)));
    if (group.length >= PER_FINGER && value > top) [found, top] = [{ hand: group[0].hand, finger: group[0].finger }, value];
  }
  return found;
}

const name = ({ hand, finger }: Finger) => `dedo ${finger} de la ${hand === 'right' ? 'derecha' : 'izquierda'}`;

/** `wrong`: el paso de cada error. `beat`: segundos por nota del pulso elegido. */
export function measure(hits: Hit[], wrong: number[], steps: number, beat: number) {
  const onsets = new Map<number, number[]>();
  for (const hit of hits) onsets.set(hit.step, [...(onsets.get(hit.step) ?? []), hit.at]);
  const failed = new Set(wrong);
  /** Tiempo de cada paso desde el anterior; los que tuvieron un error no cuentan. */
  const gapOf = new Map<number, number>();
  for (const [step, times] of onsets) {
    const before = onsets.get(step - 1);
    if (before && !failed.has(step)) gapOf.set(step, mean(times) - mean(before));
  }

  const gaps = [...gapOf.values()];
  const usual = gaps.length ? median(gaps) : 0;
  // Una parada larga pesa como mucho como el doble, para que no tape todo lo demás.
  const timing = gaps.length >= ENOUGH && usual > 0 ? mean(gaps.map((gap) => Math.min(1, Math.abs(gap - usual) / usual))) : null;
  const late =
    timing === null
      ? null
      : worst(
          hits.filter((h) => gapOf.has(h.step)).map((h) => ({ ...h, value: Math.min(2, gapOf.get(h.step)! / usual) })),
          (average) => average,
          LATE,
        );

  let force: number | null = null;
  let weak: Finger | null = null;
  if (hits.length >= ENOUGH && hits.every((h) => h.velocity !== null)) {
    // Cada mano se compara consigo misma.
    const byHand = (hand: Hand) => mean(hits.filter((h) => h.hand === hand).map((h) => h.velocity!));
    const usualForce = { right: byHand('right'), left: byHand('left') };
    const relative = hits.map((h) => ({ ...h, value: h.velocity! / usualForce[h.hand] }));
    force = Math.sqrt(mean(relative.map((s) => (s.value - 1) ** 2)));
    weak = worst(relative, (average) => 1 / average, 1 / WEAK);
  }

  const clean = wrong.length <= Math.floor(steps * CLEAN);
  const evenTime = timing !== null && timing <= EVEN_TIME;
  const evenForce = force === null || force <= EVEN_FORCE;
  const fast = usual > 0 && usual <= beat * PACE;

  // Un solo consejo: lo primero que conviene arreglar.
  const tip = !clean
    ? 'Se colaron teclas de más. Ve despacio y mira el número del dedo antes de tocar.'
    : !evenTime && late
      ? `Tu ${name(late)} llega tarde. Levántalo un poco antes de tocar.`
      : !evenForce && weak
        ? `Tu ${name(weak)} suena más flojo. Déjalo caer con el mismo peso que los demás.`
        : !evenTime
          ? 'El ritmo sale desparejo. Prueba con el metrónomo.'
          : !evenForce
            ? 'Unas notas suenan más fuerte que otras. Toca todas igual de suave.'
            : !fast
              ? 'Limpio y parejo. Cuando te salga cómodo, sigue el pulso del metrónomo.'
              : '¡Muy bien! Limpio y parejo.';

  return {
    errors: wrong.length,
    timing,
    force,
    late,
    weak,
    clean,
    evenTime,
    evenForce,
    fast,
    /** Limpia y pareja: con eso se supera la etapa. */
    good: clean && evenTime && evenForce,
    tip,
  };
}
