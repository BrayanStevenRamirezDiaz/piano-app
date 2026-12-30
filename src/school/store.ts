/** Avance de la Escuela. Vive en su propia clave y no toca lo demás. */
import { get, update } from 'idb-keyval';

export interface School {
  /** Lecciones superadas y cuándo (milisegundos desde 1970). */
  passed: Record<string, number>;
}

export const passLesson = (old: School | undefined, id: string, when: number): School => ({
  passed: { ...old?.passed, [id]: when },
});

/** La primera sin superar; null si ya están todas. Solo se marca: nada se bloquea. */
export const nextLessonId = (ids: string[], passed: School['passed']) => ids.find((id) => !(id in passed)) ?? null;

export const loadSchool = async (): Promise<School> => (await get<School>('school')) ?? { passed: {} };

export const saveLesson = (id: string) => update<School>('school', (old) => passLesson(old, id, Date.now()));
