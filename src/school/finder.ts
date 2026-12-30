/** Encontrar teclas de memoria: qué se pide, si está bien y qué toca repetir. Sin pantalla. */
import { FIRST_KEY, isBlackKey, LAST_KEY } from '../midi/notes';

export type FindLevel = 'negras' | 'blancas' | 'todas';

export interface Question {
  /** Con esto se guarda cuánto cuesta: g2 y g3 (grupos), p0 a p11 (una nota) o k36 a k96 (una tecla). */
  id: string;
  /** Las notas pedidas, contadas desde Do (0 a 11). */
  pcs: number[];
  /** La tecla exacta. Sin ella, vale cualquier octava. */
  midi?: number;
}

const note = (pc: number): Question => ({ id: `p${pc}`, pcs: [pc] });
export const keyQuestion = (midi: number): Question => ({ id: `k${midi}`, pcs: [midi % 12], midi });
const KEYS = Array.from({ length: LAST_KEY - FIRST_KEY + 1 }, (_, i) => FIRST_KEY + i);

export const QUESTIONS: Record<FindLevel, Question[]> = {
  negras: [
    { id: 'g2', pcs: [1, 3] },
    { id: 'g3', pcs: [6, 8, 10] },
  ],
  blancas: [0, 2, 4, 5, 7, 9, 11].map(note),
  todas: KEYS.map(keyQuestion),
};

export type Answer = 'bien' | 'sigue' | 'otra-zona' | 'no';

/** `pressed`: las teclas del grupo que ya se tocaron. */
export function answer(question: Question, pressed: number[], midi: number): { result: Answer; pressed: number[] } {
  if (!question.pcs.includes(midi % 12)) return { result: 'no', pressed };
  if (question.midi !== undefined && question.midi !== midi) return { result: 'otra-zona', pressed };
  // Un grupo se completa dentro de una octava: al cambiar de octava se empieza el de ahí.
  const octave = (key: number) => Math.floor(key / 12);
  const same = pressed.filter((key) => octave(key) === octave(midi));
  const next = same.includes(midi) ? same : [...same, midi];
  return { result: next.length === question.pcs.length ? 'bien' : 'sigue', pressed: next };
}

export interface Stat {
  /** Lo que se tarda, en milisegundos: un promedio en el que pesa más lo reciente. */
  ms: number;
  /** Fallos pendientes, de 0 a 3. Cada vez que sale bien se perdona uno. */
  miss: number;
}
export type Stats = Record<string, Stat>;

/** Quien se distrae no cuenta como diez veces más lento. */
const SLOWEST = 10_000;

export function record(old: Stat | undefined, ms: number, failed: boolean): Stat {
  const took = Math.min(SLOWEST, ms);
  return {
    ms: Math.round(old ? old.ms * 0.6 + took * 0.4 : took),
    miss: failed ? Math.min(3, (old?.miss ?? 0) + 1) : Math.max(0, (old?.miss ?? 0) - 1),
  };
}

/** Lo que pesa una tecla nunca vista: como una de 6 segundos. */
const UNSEEN = 6;

/** Sorteo en el que las lentas y las falladas salen más. `random` va de 0 a 1. */
export function pick(questions: Question[], stats: Stats, random: () => number = Math.random, last?: string): Question {
  const list = questions.filter((q) => q.id !== last);
  const weights = list.map(({ id }) => (stats[id] ? stats[id].ms / 1000 + 3 * stats[id].miss : UNSEEN));
  let left = random() * weights.reduce((sum, w) => sum + w, 0);
  return list.find((_, i) => (left -= weights[i]) < 0) ?? list[list.length - 1];
}

/** Preguntas por ronda. */
export const ROUND = 12;
const LIMIT: Record<FindLevel, number> = { negras: 5000, blancas: 4000, todas: 6000 };

/** `clean`: cuántas salieron a la primera; `ms`: lo que tardaron esas, de media. */
export const passedRound = (level: FindLevel, clean: number, ms: number) => clean >= ROUND - 2 && ms <= LIMIT[level];

/** Do central: desde aquí salen los saltos. */
export const HOME = 60;
/** Distancias de los saltos, en teclas blancas. */
export const JUMPS = [2, 3, 4, 5, 7, 9, 11, 14];

/** La blanca que queda a `steps` blancas de otra (negativo: hacia la izquierda). */
export function whiteFrom(midi: number, steps: number): number {
  let key = midi;
  for (let left = Math.abs(steps); left > 0; ) {
    key += Math.sign(steps);
    if (!isBlackKey(key)) left--;
  }
  return key;
}

export const jumpQuestion = (index: number, random: () => number = Math.random): Question =>
  keyQuestion(whiteFrom(HOME, random() < 0.5 ? -JUMPS[index] : JUMPS[index]));

/** `index` llega a JUMPS.length cuando ya salieron todas las distancias. */
export interface Jump {
  index: number;
  streak: number;
}

/** Dos aciertos a la primera alejan el salto; un fallo lo acerca. */
export function nextJump({ index, streak }: Jump, clean: boolean): Jump {
  if (!clean) return { index: Math.max(0, index - 1), streak: 0 };
  return streak ? { index: index + 1, streak: 0 } : { index, streak: 1 };
}

export type Speed = 'rapida' | 'regular' | 'lenta' | 'sin';

export function speed(stat: Stat | undefined): Speed {
  if (!stat) return 'sin';
  if (stat.miss >= 2 || stat.ms >= 4000) return 'lenta';
  return stat.ms < 2000 ? 'rapida' : 'regular';
}

/** Las 61 teclas repartidas según lo que se tarda en cada una. */
export function grade(stats: Stats) {
  const found: Record<Speed, number[]> = { rapida: [], regular: [], lenta: [], sin: [] };
  for (const midi of KEYS) found[speed(stats[`k${midi}`])].push(midi);
  // De las que faltan solo interesa cuántas son.
  return { ...found, sin: found.sin.length };
}
