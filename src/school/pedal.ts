/** Cálculos del pedal, sin pantalla. Los momentos van en segundos. */

export interface PedalMove {
  at: number;
  down: boolean;
}

/*
 * Márgenes amplios, pensados para quien empieza. Un cambio bueno es: tocar la nota,
 * subir el pie justo después y volver a pisar.
 */
/** Subir hasta este tiempo antes de la nota todavía vale: nadie es exacto. */
export const EARLY_TOLERANCE = 0.1;
/** Subir más tarde que esto después de la nota mezcla los dos sonidos. */
export const LATE_LIMIT = 0.7;
/** Lo que se puede tardar en volver a pisar después de subir. */
export const REPRESS_LIMIT = 1.2;
/** Una subida más vieja que esto ya no es de esta nota. */
const LOOK_BACK = 1.5;

export type Change = 'good' | 'early' | 'late' | 'none';

/** `noteAt`: cuándo sonó la nota nueva. `moves`: lo que hizo el pie, en orden. */
export function classifyChange(noteAt: number, moves: PedalMove[]): Change {
  const ups = moves
    .map((move, i) => ({ at: move.at - noteAt, again: moves.slice(i + 1).find((m) => m.down), down: move.down }))
    .filter((up) => !up.down && up.at >= -LOOK_BACK);
  const onTime = ups.filter((up) => up.at >= -EARLY_TOLERANCE - 1e-9 && up.at <= LATE_LIMIT + 1e-9);
  if (onTime.some((up) => up.again && up.again.at - noteAt - up.at <= REPRESS_LIMIT)) return 'good';
  if (onTime.length) return 'none'; // Subió a tiempo pero no volvió a pisar.
  if (ups.some((up) => up.at > LATE_LIMIT)) return 'late';
  return ups.length ? 'early' : 'none';
}

/** Cada cuántos segundos se busca pisar en la lección del pulso. */
export const PULSE = 2;
const FASTEST = 1.2;
const SLOWEST = 3.5;
/** Cuánto puede apartarse cada espacio del promedio, como parte de él. */
const UNEVEN = 0.3;

export type Pulse = 'good' | 'fast' | 'slow' | 'uneven' | 'few';

/** Juzga el tiempo entre una pisada y la siguiente. */
export function judgePulse(presses: number[]): Pulse {
  const gaps = presses.slice(1).map((at, i) => at - presses[i]);
  if (!gaps.length) return 'few';
  const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  if (mean < FASTEST) return 'fast';
  if (mean > SLOWEST) return 'slow';
  return gaps.some((gap) => Math.abs(gap - mean) > mean * UNEVEN) ? 'uneven' : 'good';
}
