/** La rutina de hoy: qué toca, cuánto dura cada paso y cuál sigue. Sin pantalla. */
import { drillDone, DRILLS } from './drills';
import { QUESTIONS, type FindLevel, type Stats } from './finder';
import { CHECKED } from './hanon';
import { LESSONS } from './lessons';
import type { School } from './store';
import { START } from './tempo';

export type StepId = 'calentar' | 'dedos' | 'memoria' | 'pedal';

export interface Step {
  id: StepId;
  name: string;
  /** La pantalla que abre. */
  route: string;
  /** Lo que se propone practicar. */
  minutes: number;
  /** Lo ya practicado hoy. */
  seconds: number;
  state: 'listo' | 'saltado' | 'pendiente';
}

/** Los cinco dedos en Do: con ellos se calienta. */
const WARM_UP = DRILLS[0];
const MEMORY = ['negras', 'blancas', 'todas', 'saltos'];
const LEVELS: FindLevel[] = ['negras', 'blancas', 'todas'];

/** El paso al que suma lo que se toca en una pantalla; null si no es de práctica. */
export function stepOfRoute(route: string): StepId | null {
  if (route === `dedos-${WARM_UP.id}`) return 'calentar';
  if (route.startsWith('dedos-')) return 'dedos';
  if (route.startsWith('memoria-')) return 'memoria';
  return route.startsWith('leccion-') ? 'pedal' : null;
}

/** El ejercicio que sigue; con todos superados, el que va más lento. */
function nextDrill({ passed, tempo }: School) {
  const offered = DRILLS.filter((d) => d !== WARM_UP && (d.group !== 'hanon' || CHECKED.includes(Number(d.label))));
  const bpm = (id: string) => tempo?.[id]?.bpm ?? START.bpm;
  return offered.find((d) => !drillDone(d, passed)) ?? [...offered].sort((a, b) => bpm(a.id) - bpm(b.id))[0];
}

/** Lo que cuesta un juego, de media: segundos más 3 por fallo pendiente (sin medir: 6). */
function cost(level: FindLevel, stats: Stats) {
  const all = QUESTIONS[level].map(({ id }) => (stats[id] ? stats[id].ms / 1000 + 3 * stats[id].miss : 6));
  return all.reduce((sum, c) => sum + c, 0) / all.length;
}

/** El juego que sigue; con todos superados, el que más cuesta. */
function nextGame({ passed, memory }: School) {
  const stats = memory?.stats ?? {};
  return MEMORY.find((g) => !(`memoria-${g}` in passed)) ?? [...LEVELS].sort((a, b) => cost(b, stats) - cost(a, stats))[0];
}

/** La lección que sigue; con todas superadas, la que hace más que no se practica. */
function nextLesson({ passed }: School) {
  return (LESSONS.find((l) => !(l.id in passed)) ?? [...LESSONS].sort((a, b) => passed[a.id] - passed[b.id])[0]).id;
}

/** `goal`: la meta diaria en minutos, que se reparte entre los pasos. */
export function routine(school: School, goal: number, day: string): Step[] {
  const today = school.routine?.day === day ? school.routine : undefined;
  // Mientras falten los cinco dedos, calentar es aprenderlos: un solo paso con el tiempo de los dos.
  const learning = !drillDone(WARM_UP, school.passed);
  const plan: [id: StepId, name: string, route: string, share: number][] = [
    ['calentar', learning ? 'Calentar y dedos' : 'Calentar', `dedos-${WARM_UP.id}`, learning ? 3 : 1],
    ...(learning ? [] : [['dedos', 'Dedos', `dedos-${nextDrill(school).id}`, 2] as [StepId, string, string, number]]),
    ['memoria', 'Memoria', `memoria-${nextGame(school)}`, 1],
    ['pedal', 'Pedal', `leccion-${nextLesson(school)}`, 1],
  ];
  return plan.map(([id, name, route, share]) => {
    const minutes = (goal * share) / 5;
    const seconds = today?.seconds[id] ?? 0;
    const state = seconds >= minutes * 60 ? 'listo' : today?.skipped.includes(id) ? 'saltado' : 'pendiente';
    return { id, name, route, minutes, seconds, state };
  });
}

/** El siguiente paso pendiente después de `after`, dando la vuelta; null si no queda otro. */
export function nextStep(steps: Step[], after?: StepId): Step | null {
  const at = steps.findIndex((s) => s.id === after);
  return [...steps.slice(at + 1), ...steps.slice(0, Math.max(0, at))].find((s) => s.state === 'pendiente') ?? null;
}
