/** La velocidad de cada ejercicio y el descanso de las manos. Cálculo puro. */

/** `bpm`: notas por minuto. `streak`: vueltas buenas seguidas. */
export interface Tempo {
  bpm: number;
  streak: number;
}

export const START: Tempo = { bpm: 60, streak: 0 };
export const SLOWEST = 40;
export const FASTEST = 144;
const CHANGE = 8;

/** Sube tras dos vueltas limpias, parejas y al ritmo; baja si hubo fallos. */
export function nextTempo({ bpm, streak }: Tempo, round: { clean: boolean; good: boolean; fast: boolean }): Tempo {
  if (!round.clean) return { bpm: Math.max(SLOWEST, bpm - CHANGE), streak: 0 };
  if (!round.good || !round.fast) return { bpm, streak: 0 };
  return streak ? { bpm: Math.min(FASTEST, bpm + CHANGE), streak: 0 } : { bpm, streak: 1 };
}

/** Segundos de técnica antes de proponer una pausa. */
export const REST_AFTER = 4 * 60;
/** Parar este rato ya cuenta como descanso. */
const RESTED = 60;
/** Lo más que suma una espera entre dos notas. */
const MOST = 5;

export function createRest() {
  let played = 0;
  let last = -Infinity;
  return {
    /** Avisar en cada tecla, con su segundo. */
    note(at: number) {
      const gap = at - last;
      played = gap >= RESTED ? 0 : played + Math.min(MOST, Math.max(0, gap));
      last = at;
    },
    get due() {
      return played >= REST_AFTER;
    },
    /** Ya se propuso: volver a contar. */
    reset() {
      played = 0;
    },
  };
}
