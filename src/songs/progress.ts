/** Progreso de práctica: cálculos puros y, al final, lo que los guarda. */
import { get, getMany, keys, update } from 'idb-keyval';
import { measureAt, onKeyboard, type Note, type Song } from './model';

export interface SongProgress {
  /** Milisegundos desde 1970 de la última vez que se tocó. */
  lastPlayed?: number;
  times: number;
  /** Compases (desde 0) que salieron sin errores la última vez que se tocaron. */
  clean: number[];
}
export interface Day {
  seconds: number;
  /** Meta en minutos que había ese día: cambiarla después no reescribe la racha. */
  goal: number;
}
/** Días practicados, por fecha local `AAAA-MM-DD`. */
export type Days = Record<string, Day>;
export type Difficulty = 'fácil' | 'medio' | 'difícil';

export const GOALS = [5, 10, 20, 30];
export const DEFAULT_GOAL = 10;
/** Segundos sin pulsar una tecla a partir de los cuales ya no se cuenta el tiempo. */
export const IDLE_LIMIT = 10;

const pad = (n: number) => String(n).padStart(2, '0');

export const dayKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const dayBefore = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1, 12);

/** Días seguidos que cumplieron la meta. Si hoy aún no se cumple, se cuenta hasta ayer. */
export function streak(days: Days, goal: number, today: Date): number {
  const met = (date: Date, target?: number) => {
    const day = days[dayKey(date)];
    return !!day && day.seconds >= (target ?? day.goal) * 60;
  };
  let count = met(today, goal) ? 1 : 0;
  for (let date = dayBefore(today); met(date); date = dayBefore(date)) count++;
  return count;
}

export function lastPlayedText(when: number, today: Date): string {
  const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  // Redondeado, porque al cambiar de horario un día no dura 24 horas.
  const ago = Math.round((midnight(today) - midnight(new Date(when))) / 86_400_000);
  return ago <= 0 ? 'hoy' : ago === 1 ? 'ayer' : `hace ${ago} días`;
}

/** Cuenta el tiempo en que de verdad se está tocando. Los momentos van en segundos. */
export class ActiveTime {
  private lastPress = -Infinity;
  /** Segundos contados que todavía no se han guardado. */
  pending = 0;

  press(now: number): void {
    this.lastPress = now;
  }

  /** `active` es false en pausa, al escuchar o en el resumen. */
  tick(seconds: number, now: number, active: boolean): void {
    if (active && now - this.lastPress <= IDLE_LIMIT) this.pending += seconds;
  }

  take(): number {
    const seconds = this.pending;
    this.pending = 0;
    return seconds;
  }

  giveBack(seconds: number): void {
    this.pending += seconds;
  }
}

/** 0 sin terminar, 1 por terminar, 2 desde 80 % y 3 desde 95 %. `percent` es el puntaje guardado. */
export const stars = (percent: number | undefined) =>
  percent === undefined ? 0 : percent >= 95 ? 3 : percent >= 80 ? 2 : 1;

/**
 * Las estrellas que se ganarían terminando con la precisión que se lleva. `null`: no se muestran,
 * porque el puntaje no se va a guardar o todavía no se ha completado ningún paso.
 */
export const liveStars = (
  results: { percent: number; right: number | null; left: number | null },
  savesScore: boolean,
) => (savesScore && (results.right !== null || results.left !== null) ? stars(results.percent) : null);

/** Récord solo si supera un puntaje que ya estaba: la primera vez no hay nada que superar. */
export const isRecord = (percent: number, best: number | undefined) => best !== undefined && percent > best;

/** Porcentaje de compases con notas que salieron limpios la última vez. */
export function mastery(song: Song, clean: number[]): number {
  const measures = new Set(song.notes.filter((n) => onKeyboard(n.midi)).map((n) => measureAt(song, n.start)));
  if (measures.size === 0) return 0;
  return Math.round((clean.filter((m) => measures.has(m)).length / measures.size) * 100);
}

/**
 * Suma puntos por velocidad (notas o acordes por segundo), acordes, dos manos y saltos:
 * hasta 1 punto es fácil, hasta 3 medio y desde 4 difícil.
 */
export function difficulty(song: Song): Difficulty {
  const notes = song.notes.filter((n) => onKeyboard(n.midi)).sort((a, b) => a.start - b.start);
  if (notes.length === 0) return 'fácil';

  /** Agrupa en pasos las notas que empiezan juntas. */
  const steps = (list: Note[]) => {
    const found: Note[][] = [];
    for (const note of list) {
      const last = found.at(-1);
      if (last && note.start - last[0].start <= 0.04) last.push(note);
      else found.push([note]);
    }
    return found;
  };
  const all = steps(notes);
  const speed = (all.length - 1) / (all.at(-1)![0].start - notes[0].start || 1);

  let chords = 0;
  let jumps = 0;
  let total = 0;
  const hands = (['right', 'left'] as const).map((hand) => steps(notes.filter((n) => n.hand === hand)));
  for (const hand of hands) {
    const low = hand.map((step) => Math.min(...step.map((n) => n.midi)));
    total += hand.length;
    chords += hand.filter((step) => step.length > 1).length;
    // Salto: moverse más de una quinta de un paso al siguiente.
    jumps += low.filter((midi, i) => i > 0 && Math.abs(midi - low[i - 1]) > 7).length;
  }

  const level = (value: number, some: number, many: number) => (value > many ? 2 : value > some ? 1 : 0);
  const points =
    level(speed, 2.5, 4.5) +
    level(chords / total, 0.15, 0.5) +
    level(jumps / total, 0.1, 0.3) +
    (hands.every((hand) => hand.length > 0) ? 1 : 0);
  return points >= 4 ? 'difícil' : points >= 2 ? 'medio' : 'fácil';
}

export const played = (old: SongProgress | undefined, now: number): SongProgress => ({
  clean: old?.clean ?? [],
  times: (old?.times ?? 0) + 1,
  lastPlayed: now,
});

export function measureDone(old: SongProgress | undefined, measure: number, clean: boolean): SongProgress {
  const others = (old?.clean ?? []).filter((m) => m !== measure);
  return { ...old, times: old?.times ?? 0, clean: (clean ? [...others, measure] : others).sort((a, b) => a - b) };
}

export const addSeconds = (old: Day | undefined, seconds: number, goal: number): Day => ({
  seconds: (old?.seconds ?? 0) + seconds,
  goal,
});

// Guardado. `update` lee y escribe en una sola transacción: dos llamadas a la vez no se pisan.

export const loadProgress = (id: string) => get<SongProgress>(`progress:${id}`);

export const markPlayed = (id: string) => update<SongProgress>(`progress:${id}`, (old) => played(old, Date.now()));

export const saveMeasure = (id: string, measure: number, clean: boolean) =>
  update<SongProgress>(`progress:${id}`, (old) => measureDone(old, measure, clean));

export const addPracticeTime = (seconds: number, now: Date, goal: number) =>
  update<Day>(`day:${dayKey(now)}`, (old) => addSeconds(old, seconds, goal));

export async function loadDays(): Promise<Days> {
  const found = (await keys()).filter((k): k is string => typeof k === 'string' && k.startsWith('day:'));
  const values = await getMany<Day>(found);
  return Object.fromEntries(found.map((key, i) => [key.slice(4), values[i]!]));
}

export function readGoal(): number {
  const saved = Number(localStorage.getItem('piano.goal'));
  return GOALS.includes(saved) ? saved : DEFAULT_GOAL;
}

export async function saveGoal(goal: number): Promise<void> {
  localStorage.setItem('piano.goal', String(goal));
  // Lo ya practicado hoy pasa a medirse con la meta nueva.
  const today = `day:${dayKey(new Date())}`;
  if (await get(today)) await update<Day>(today, (old) => addSeconds(old, 0, goal));
}
