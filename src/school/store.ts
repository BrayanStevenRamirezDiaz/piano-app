/** Avance de la Escuela. Vive en su propia clave y no toca lo demás. */
import { get, update } from 'idb-keyval';
import type { Tempo } from './tempo';

export interface School {
  /** Lecciones y etapas superadas, y cuándo (milisegundos desde 1970). */
  passed: Record<string, number>;
  /** Velocidad de cada ejercicio de dedos. */
  tempo?: Record<string, Tempo>;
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

/** La primera sin superar; null si ya están todas. Solo se marca: nada se bloquea. */
export const nextLessonId = (ids: string[], passed: School['passed']) => ids.find((id) => !(id in passed)) ?? null;

export const loadSchool = async (): Promise<School> => (await get<School>('school')) ?? { passed: {} };

export const saveLesson = (id: string) => update<School>('school', (old) => passLesson(old, id, Date.now()));
export const saveTempo = (id: string, tempo: Tempo) => update<School>('school', (old) => withTempo(old, id, tempo));
