/** Medallas: cálculos puros y, al final, lo que las guarda. */
import { update } from 'idb-keyval';
import { drillDone, DRILLS } from '../school/drills';
import { grade } from '../school/finder';
import { LESSONS } from '../school/lessons';
import { loadSchool, type School } from '../school/store';
import { DEMO } from './demo';
import { levelInfo, loadTotals, totalPoints, type Level } from './level';
import { bestScore, listSongs } from './library';
import { loadDays, loadProgress, mastery, readGoal, stars, streak, type Days } from './progress';

/** Lo que se mira para saber qué medallas se cumplen. */
export interface MedalData {
  /** Mejor puntaje de cada canción. Solo lo tienen las terminadas con las dos manos y sin saltar. */
  bests: (number | undefined)[];
  masteries: number[];
  /** La racha de días más larga. */
  streakDays: number;
  notes: number;
  /** La mejor racha de aciertos seguidos. */
  streak: number;
  /** El avance de la Escuela. */
  school?: School;
}

/** Un cambio limpio: el que se anota al salir, o una lección de cambio ya superada. */
const CHANGES = ['logro-cambio', ...LESSONS.filter((l) => l.kind === 'change').map((l) => l.id)];

const LIST = [
  {
    id: 'finished',
    name: 'Primera canción',
    how: 'Termina una canción con las dos manos, sin repetir ni saltar.',
    met: (d: MedalData) => d.bests.some((best) => best !== undefined),
  },
  {
    id: 'three-stars',
    name: 'Tres estrellas',
    how: 'Consigue 3 estrellas en una canción.',
    met: (d: MedalData) => d.bests.some((best) => stars(best) === 3),
  },
  {
    id: 'week',
    name: 'Una semana',
    how: 'Cumple tu meta 7 días seguidos.',
    met: (d: MedalData) => d.streakDays >= 7,
  },
  {
    id: 'month',
    name: 'Un mes',
    how: 'Cumple tu meta 30 días seguidos.',
    met: (d: MedalData) => d.streakDays >= 30,
  },
  {
    id: 'notes-1000',
    name: '1000 notas',
    how: 'Acierta 1000 notas en total.',
    met: (d: MedalData) => d.notes >= 1000,
  },
  {
    id: 'notes-10000',
    name: '10 000 notas',
    how: 'Acierta 10 000 notas en total.',
    met: (d: MedalData) => d.notes >= 10000,
  },
  {
    id: 'combo',
    name: '50 seguidos',
    how: 'Acierta 50 notas seguidas sin fallar.',
    met: (d: MedalData) => d.streak >= 50,
  },
  {
    id: 'mastered',
    name: 'Canción dominada',
    how: 'Llega al 100% de dominio en una canción.',
    met: (d: MedalData) => d.masteries.some((percent) => percent === 100),
  },
  {
    id: 'pedal-change',
    name: 'Cambio limpio',
    how: 'Haz tu primer cambio de pedal limpio en la Escuela.',
    met: (d: MedalData) => CHANGES.some((id) => id in (d.school?.passed ?? {})),
  },
  {
    id: 'hanon',
    name: 'Hanon 1 a 20',
    how: 'Supera las cuatro etapas de los 20 ejercicios de Hanon.',
    met: (d: MedalData) => DRILLS.filter((drill) => drill.group === 'hanon').every((drill) => drillDone(drill, d.school?.passed ?? {})),
  },
  {
    id: 'keyboard',
    name: 'Teclado de memoria',
    how: 'En tu mapa, las 61 teclas medidas y ninguna lenta o con fallos.',
    met: (d: MedalData) => {
      const found = grade(d.school?.memory?.stats ?? {});
      return found.sin === 0 && found.lenta.length === 0;
    },
  },
] as const;

export type MedalId = (typeof LIST)[number]['id'];
export interface Medal {
  id: MedalId;
  name: string;
  /** Cómo se consigue. */
  how: string;
}
export const MEDALS: readonly Medal[] = LIST;
/** Las ganadas, con los milisegundos desde 1970 en que se ganó cada una. */
export type Earned = Partial<Record<MedalId, number>>;

export const metMedals = (data: MedalData): MedalId[] => LIST.filter((m) => m.met(data)).map((m) => m.id);

/** La racha más larga de todo lo guardado. Como en la racha actual, hoy se mide con la meta actual. */
export function longestStreak(days: Days, goal: number, today: Date): number {
  const past = Object.entries(days).map(([key, day]) => {
    const [year, month, date] = key.split('-').map(Number);
    return streak(days, day.goal, new Date(year, month - 1, date, 12));
  });
  return Math.max(streak(days, goal, today), ...past);
}

/** Suma las que faltaban. Una ganada no se quita ni cambia de fecha. */
export function grant(old: Earned | undefined, met: MedalId[], now: number): Earned {
  const earned = { ...old };
  for (const id of met) earned[id] ??= now;
  return earned;
}

export interface Awards {
  points: number;
  level: Level;
  medals: Earned;
}

/** Lo ganado entre dos momentos. `level` solo viene si se subió. */
export const newAwards = (before: Awards, after: Awards) => ({
  level: after.level.level > before.level.level ? after.level.level : undefined,
  medals: MEDALS.filter((m) => m.id in after.medals && !(m.id in before.medals)),
});

/** Guarda las medallas que ya se cumplen y devuelve todas las ganadas, con los puntos y el nivel. */
export async function syncAwards(goal = readGoal(), now = new Date()): Promise<Awards> {
  const songs = [DEMO, ...(await listSongs())];
  const [days, totals, school, saved] = await Promise.all([
    loadDays(),
    loadTotals(),
    loadSchool(),
    Promise.all(songs.map((song) => Promise.all([bestScore(song.id), loadProgress(song.id)]))),
  ]);
  const met = metMedals({
    bests: saved.map(([best]) => best),
    masteries: songs.map((song, i) => mastery(song, saved[i][1]?.clean ?? [])),
    streakDays: longestStreak(days, goal, now),
    notes: totals.notes,
    streak: totals.streak,
    school,
  });
  let medals: Earned = {};
  // Dentro de `update`, para que dos llamadas a la vez no se pisen.
  await update<Earned>('medals', (old) => (medals = grant(old, met, now.getTime())));
  const points = totalPoints(days, totals.notes);
  return { points, level: levelInfo(points), medals };
}
