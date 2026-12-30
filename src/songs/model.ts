import { FIRST_KEY, LAST_KEY } from '../midi/notes';

export type Hand = 'right' | 'left';

export interface Note {
  midi: number;
  /** Segundos desde el inicio, a velocidad normal. */
  start: number;
  duration: number;
  hand: Hand;
  /** Dedo indicado (1 = pulgar). Si está, manda sobre la sugerencia. */
  finger?: number;
}

export interface Song {
  id: string;
  title: string;
  notes: Note[];
  /** Segundo en que empieza cada compás. */
  measures: number[];
  /** Tramos con el pedal pisado, si el archivo los trae. Solo sirven de guía. */
  pedal?: Span[];
}

export interface Span {
  from: number;
  to: number;
}

export const onKeyboard = (midi: number) => midi >= FIRST_KEY && midi <= LAST_KEY;

export const songEnd = (song: Song) => song.notes.reduce((end, n) => Math.max(end, n.start + n.duration), 0);

/** Índice (desde 0) del compás que contiene ese segundo. */
export function measureAt(song: Song, time: number): number {
  let index = 0;
  while (index + 1 < song.measures.length && song.measures[index + 1] <= time + 1e-6) index++;
  return index;
}

/** Octavas que conviene mover la canción para que quepan más notas en las 61 teclas. */
export function bestOctaveShift(notes: { midi: number }[]): number {
  let best = 0;
  const fits = (shift: number) => notes.filter((n) => onKeyboard(n.midi + shift * 12)).length;
  for (const shift of [-1, 1, -2, 2, -3, 3]) if (fits(shift) > fits(best)) best = shift;
  return best;
}
