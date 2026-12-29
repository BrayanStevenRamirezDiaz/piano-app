/** "Oír un trozo": los primeros segundos de una canción. No depende de la pantalla. */
import type { Note } from '../songs/model';
import { ListenQueue } from './listen';

export const PREVIEW_SECONDS = 10;

export class Preview {
  private queue = new ListenQueue();
  private time: number;
  private readonly end: number;

  constructor(
    private notes: Note[],
    private play: (midi: number, seconds: number, delay: number) => void,
  ) {
    // Desde la primera nota: algunas canciones empiezan con un silencio largo.
    this.time = notes.length ? Math.min(...notes.map((n) => n.start)) : 0;
    const last = notes.reduce((end, n) => Math.max(end, n.start + n.duration), 0);
    this.end = Math.min(this.time + PREVIEW_SECONDS, last);
  }

  /** Avanza `seconds` y manda a sonar lo que toca. Devuelve false cuando ya terminó. */
  step(seconds: number, latency: number): boolean {
    for (const { note, delay } of this.queue.take(this.notes, this.time, 1, latency, { start: 0, end: this.end })) {
      this.play(note.midi, Math.min(note.duration, this.end - note.start), delay);
    }
    this.time += seconds;
    return this.time < this.end - 1e-6;
  }
}
