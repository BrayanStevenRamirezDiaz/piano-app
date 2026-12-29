/** Qué notas suenan al escuchar la canción. Es cálculo puro: no hace ningún sonido. */
import type { Note } from '../songs/model';

/** El tramo que se toca, en segundos de canción. */
export interface Range {
  start: number;
  end: number;
}

const inRange = (note: Note, { start, end }: Range) => note.start >= start - 1e-6 && note.start < end - 1e-6;

/** Segundos reales de adelanto con que se programan las notas, para que un tirón de la pantalla no las mueva. */
const LOOKAHEAD = 0.15;

/** Reparte las notas que hay que mandar a sonar: cada una sale una sola vez. */
export class ListenQueue {
  /** Las notas que empiezan antes de este segundo de canción ya se mandaron. */
  private sent = -Infinity;
  private last = -Infinity;

  /** Olvida lo mandado. Hay que llamarlo cuando se anula el sonido programado (pausa, salto…). */
  reset(): void {
    this.sent = -Infinity;
  }

  /**
   * Las notas nuevas en este cuadro y en cuántos segundos reales programar cada una.
   * `time` es el segundo de canción y `latency` lo que tarda el audio en oírse.
   */
  take(notes: Note[], time: number, speed: number, latency: number, range: Range) {
    // Si la canción volvió atrás (se repite el tramo), se empieza de nuevo.
    if (time < this.last) this.reset();
    this.last = time;
    const from = Math.max(this.sent, time);
    const to = time + (LOOKAHEAD + latency) * speed;
    if (to <= from) return [];
    this.sent = to;
    return notes
      .filter((n) => n.start >= from && n.start < to && inRange(n, range))
      .map((note) => ({ note, delay: Math.max(0, (note.start - time) / speed - latency) }));
  }
}

/** Notas que están sonando en ese segundo: sus teclas se ven encendidas. */
export const soundingNotes = (notes: Note[], time: number, range: Range) =>
  notes.filter((n) => n.start <= time && time < n.start + n.duration && inRange(n, range));
