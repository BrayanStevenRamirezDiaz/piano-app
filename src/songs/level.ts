/** Nivel de pianista: cálculos puros y, al final, lo que se guarda para él. */
import { get, update } from 'idb-keyval';
import type { Days } from './progress';

/** 10 puntos por minuto practicado. */
const SECONDS_PER_POINT = 6;

/** Notas acertadas en total y la mejor racha de aciertos seguidos. Solo crecen. */
export interface Totals {
  notes: number;
  streak: number;
}

/**
 * Los minutos de todos los días guardados más 1 punto por nota acertada. Ninguna de las dos cosas
 * se borra, así que los puntos (y el nivel) nunca bajan.
 */
export function totalPoints(days: Days, notes: number): number {
  const seconds = Object.values(days).reduce((sum, day) => sum + day.seconds, 0);
  return Math.floor(seconds / SECONDS_PER_POINT) + notes;
}

/** Puntos que hacen falta para llegar a un nivel: cada uno pide 100 más que el anterior. */
export const pointsFor = (level: number) => 50 * level * (level - 1);

export interface Level {
  level: number;
  /** Puntos ganados dentro de este nivel. */
  done: number;
  /** Puntos que separan este nivel del siguiente. */
  needed: number;
}

export function levelInfo(points: number): Level {
  let level = 1;
  while (pointsFor(level + 1) <= points) level++;
  return { level, done: points - pointsFor(level), needed: pointsFor(level + 1) - pointsFor(level) };
}

export const addTotals = (old: Totals | undefined, notes: number, streak: number): Totals => ({
  notes: (old?.notes ?? 0) + notes,
  streak: Math.max(old?.streak ?? 0, streak),
});

export const loadTotals = async () => (await get<Totals>('totals')) ?? { notes: 0, streak: 0 };

export const addPlayed = (notes: number, streak: number) =>
  update<Totals>('totals', (old) => addTotals(old, notes, streak));
