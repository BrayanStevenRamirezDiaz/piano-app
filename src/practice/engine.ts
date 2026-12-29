import { measureAt, onKeyboard, songEnd, type Hand, type Note, type Song } from '../songs/model';

export type HandChoice = 'both' | Hand;
export interface Loop {
  /** Compases desde 0, ambos incluidos. */
  from: number;
  to: number;
}
export interface Target {
  midi: number;
  hand: Hand;
}
interface Step {
  time: number;
  measure: number;
  notes: Target[];
}
export type PressResult = 'hit' | 'wrong' | 'early' | 'ignored';

/** Notas que empiezan con esta diferencia o menos se tocan como un solo paso. */
const CHORD_WINDOW = 0.04;
/** Cuánto antes de tiempo se acepta una pulsación, en segundos reales. */
const EARLY = 0.15;
/** Segundos de canción que se ven caer antes de la primera nota. */
const LEAD_IN = 1.5;
/** Margen para no contar como error lo que toca la mano que no se practica. */
const OTHER_HAND_MARGIN = 0.3;

interface Tally {
  total: number;
  clean: number;
}

export class Practice {
  time = 0;
  speed = 1;
  errors = 0;
  hits = 0;
  finished = false;
  /** En pausa la canción se congela y no se cuentan las pulsaciones. */
  paused = false;
  private readonly steps: Step[] = [];
  private readonly stepByNote = new Map<Note, number>();
  private readonly start: number;
  private readonly end: number;
  private index = 0;
  private stepErrors = 0;
  private done = new Set<number>();
  private tally: Record<Hand, Tally> = { right: { total: 0, clean: 0 }, left: { total: 0, clean: 0 } };
  private measureErrors = new Map<number, number>();

  constructor(
    readonly song: Song,
    readonly hand: HandChoice = 'both',
    readonly loop: Loop | null = null,
  ) {
    this.start = loop ? song.measures[loop.from] : 0;
    this.end = (loop ? song.measures[loop.to + 1] : undefined) ?? songEnd(song);

    const notes = song.notes
      .filter((n) => this.required(n) && n.start >= this.start - 1e-6 && n.start < this.end - 1e-6)
      .sort((a, b) => a.start - b.start);
    for (const note of notes) {
      let step = this.steps.at(-1);
      if (!step || note.start - step.time > CHORD_WINDOW) {
        step = { time: note.start, measure: measureAt(song, note.start), notes: [] };
        this.steps.push(step);
      }
      if (!step.notes.some((n) => n.midi === note.midi)) step.notes.push({ midi: note.midi, hand: note.hand });
      this.stepByNote.set(note, this.steps.length - 1);
    }
    this.time = this.start - LEAD_IN;
  }

  required(note: { midi: number; hand: Hand }): boolean {
    return onKeyboard(note.midi) && (this.hand === 'both' || note.hand === this.hand);
  }

  /** Segundo de cada paso, en orden. */
  get stepTimes(): number[] {
    return this.steps.map((step) => step.time);
  }

  /** Índice del paso que se está pidiendo; si ya no quedan, es la cantidad de pasos. */
  get currentStep(): number {
    return this.index;
  }

  /** Paso al que pertenece una nota de la canción, o undefined si no se pide. */
  stepOf(note: Note): number | undefined {
    return this.stepByNote.get(note);
  }

  /** Notas que faltan por tocar en el paso actual. */
  pending(): Target[] {
    return this.steps[this.index]?.notes.filter((n) => !this.done.has(n.midi)) ?? [];
  }

  /** True cuando la canción está detenida esperando una tecla. */
  get waiting(): boolean {
    const step = this.steps[this.index];
    return !!step && this.time >= step.time;
  }

  advance(seconds: number): void {
    if (this.finished || this.paused) return;
    const step = this.steps[this.index];
    const next = this.time + seconds * this.speed;
    if (step) {
      this.time = Math.min(next, Math.max(this.time, step.time));
      return;
    }
    this.time = next;
    if (this.time < this.end) return;
    if (!this.loop) {
      this.finished = true;
      return;
    }
    this.index = 0;
    this.time = this.start - LEAD_IN;
  }

  press(midi: number): PressResult {
    const step = this.steps[this.index];
    if (this.finished || this.paused || !step) return 'ignored';

    if (step.notes.some((n) => n.midi === midi)) {
      if (this.done.has(midi)) return 'ignored';
      if ((step.time - this.time) / this.speed > EARLY) return 'early';
      this.done.add(midi);
      this.hits++;
      if (this.pending().length === 0) this.completeStep(step);
      return 'hit';
    }
    if (this.playedByOtherHand(midi)) return 'ignored';

    this.errors++;
    this.stepErrors++;
    this.measureErrors.set(step.measure, (this.measureErrors.get(step.measure) ?? 0) + 1);
    return 'wrong';
  }

  private playedByOtherHand(midi: number): boolean {
    return this.song.notes.some(
      (n) =>
        n.midi === midi &&
        !this.required(n) &&
        this.time >= n.start - OTHER_HAND_MARGIN &&
        this.time <= n.start + n.duration + OTHER_HAND_MARGIN,
    );
  }

  private completeStep(step: Step): void {
    for (const note of step.notes) {
      this.tally[note.hand].total++;
      if (this.stepErrors === 0) this.tally[note.hand].clean++;
    }
    this.index++;
    this.stepErrors = 0;
    this.done.clear();
  }

  results() {
    const percent = ({ clean, total }: Tally) => (total ? Math.round((clean / total) * 100) : null);
    const { right, left } = this.tally;
    return {
      percent: percent({ clean: right.clean + left.clean, total: right.total + left.total }) ?? 0,
      right: percent(right),
      left: percent(left),
      errors: this.errors,
      /** Hasta dos compases con más errores, del peor al menos malo. */
      hardest: [...this.measureErrors]
        .sort((a, b) => b[1] - a[1] || a[0] - b[0])
        .slice(0, 2)
        .map(([measure]) => measure),
    };
  }
}
