/** Avance de la Escuela. Vive en su propia clave y no toca lo demás. */
import { get, update } from 'idb-keyval';
import type { Stats } from './finder';
import type { Tempo } from './tempo';

export interface School {
  /** Lecciones y etapas superadas, y cuándo (milisegundos desde 1970). */
  passed: Record<string, number>;
  /** Velocidad de cada ejercicio de dedos. */
  tempo?: Record<string, Tempo>;
  /** Teclado de memoria: cuánto cuesta cada tecla y por qué distancia van los saltos. */
  memory?: { stats: Stats; jump?: number };
}

export const passLesson = (old: School | undefined, id: string, when: number): School => ({
  ...old,
  passed: { ...old?.passed, [id]: when },
});

export const withTempo = (old: School | undefined, id: string, tempo: Tempo): School => ({
  ...old,
  passed: old?.passed ?? {},
  tempo: { ...old?.tempo, [id]: tempo },
});

/** Suma lo medido en memoria; `jump`, solo si cambió. */
export const withMemory = (old: School | undefined, stats: Stats, jump?: number): School => ({
  ...old,
  passed: old?.passed ?? {},
  memory: { ...old?.memory, stats: { ...old?.memory?.stats, ...stats }, ...(jump === undefined ? {} : { jump }) },
});

/** La primera sin superar; null si ya están todas. Solo se marca: nada se bloquea. */
export const nextLessonId = (ids: string[], passed: School['passed']) => ids.find((id) => !(id in passed)) ?? null;

export const loadSchool = async (): Promise<School> => (await get<School>('school')) ?? { passed: {} };

export const saveLesson = (id: string) => update<School>('school', (old) => passLesson(old, id, Date.now()));
export const saveTempo = (id: string, tempo: Tempo) => update<School>('school', (old) => withTempo(old, id, tempo));
export const saveMemory = (stats: Stats, jump?: number) => update<School>('school', (old) => withMemory(old, stats, jump));
