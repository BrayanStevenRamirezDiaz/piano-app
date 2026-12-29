/** Qué notas suenan al escuchar la canción. Es cálculo puro: no hace ningún sonido. */
import type { Note } from '../songs/model';

/** El tramo que se toca, en segundos de canción. */
export interface Range {
  start: number;
  end: number;
}

const inRange = (note: Note, { start, end }: Range) => note.start >= start - 1e-6 && note.start < end - 1e-6;

/** Notas que empiezan después de `from` y hasta `to`: las que hay que hacer sonar en este cuadro. */
export const startingNotes = (notes: Note[], from: number, to: number, range: Range) =>
  notes.filter((n) => n.start > from && n.start <= to && inRange(n, range));

/** Notas que están sonando en ese segundo: sus teclas se ven encendidas. */
export const soundingNotes = (notes: Note[], time: number, range: Range) =>
  notes.filter((n) => n.start <= time && time < n.start + n.duration && inRange(n, range));
