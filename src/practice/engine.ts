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
/** Velocidades por las que sube la velocidad automática. */
export const AUTO_SPEEDS = [0.5, 0.75, 1];

/** La velocidad de la vuelta siguiente: sube un escalón solo si no hubo errores. */
export const nextSpeed = (speed: number, lapErrors: number) =>
  lapErrors > 0 ? speed : (AUTO_SPEEDS.find((faster) => faster > speed) ?? speed);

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
  /** Escuchar: la canción avanza sola, sin pedir teclas. */
  listening = false;
  /** Ritmo libre: se acepta la nota correcta aunque llegue antes de tiempo. */
  freeTempo = false;
  /** Velocidad automática: al repetir un tramo, sube después de cada vuelta sin errores. */
  auto = false;
  /** Con saltos, el puntaje no vale para guardarlo. */
  jumped = false;
  /** Avisa de cada compás tocado: limpio al terminarlo, o no limpio al primer error. */
  onMeasure?: (measure: number, clean: boolean) => void;
  /** Avisa al dar cada vuelta de un tramo; `complete`: false si se saltaron notas. */
  onLap?: (complete: boolean) => void;
  /** True si el compás por el que se va ya tuvo un error. */
  private dirty = false;
  private readonly steps: Step[] = [];
  private readonly stepByNote = new Map<Note, number>();
  private readonly start: number;
  private readonly end: number;
  private index = 0;
  /** Segundo desde el que se toca: el principio, el del tramo o el del compás al que se saltó. */
  private from: number;
  private lapErrors = 0;
  /** False si en esta vuelta se saltaron notas. */
  private lapComplete = true;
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
    this.from = this.start;
    this.time = this.start - LEAD_IN;
  }

  /** Parte de la canción que se toca: toda, o el tramo que se repite. */
  get range() {
    return { start: this.start, end: this.end };
  }

  /** Compás (desde 0) por el que va la canción. */
  get measure(): number {
    return measureAt(this.song, Math.max(this.time, this.from));
  }

  get savesScore(): boolean {
    return this.hand === 'both' && !this.loop && !this.jumped;
  }

  /** Salta a un compás. Devuelve false, sin moverse, si está fuera del tramo que se repite. */
  seek(measure: number): boolean {
    const to = Math.min(this.song.measures.length - 1, Math.max(0, measure));
    if (this.loop && (to < this.loop.from || to > this.loop.to)) return false;
    this.from = this.song.measures[to];
    this.time = this.from - LEAD_IN;
    const next = this.steps.findIndex((step) => step.measure >= to);
    this.index = next < 0 ? this.steps.length : next;
    this.done.clear();
    this.stepErrors = 0;
    this.dirty = false;
    this.finished = false;
    this.jumped = true;
    // Volver al principio del tramo empieza una vuelta nueva; saltar a otro sitio la anula.
    this.lapComplete = !!this.loop && to === this.loop.from;
    this.lapErrors = this.lapComplete ? 0 : this.lapErrors;
    return true;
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

  /** Compás del paso que se está pidiendo, que es donde cuentan los errores. */
  get askedMeasure(): number | undefined {
    return this.steps[this.index]?.measure;
  }

  /** Notas que faltan por tocar en el paso actual. */
  pending(): Target[] {
    return this.steps[this.index]?.notes.filter((n) => !this.done.has(n.midi)) ?? [];
  }

  /** True cuando la canción está detenida esperando una tecla. */
  get waiting(): boolean {
    const step = this.steps[this.index];
    return !this.listening && !!step && this.time >= step.time;
  }

  advance(seconds: number): void {
    if (this.finished || this.paused) return;
    const step = this.steps[this.index];
    const next = this.time + seconds * this.speed;
    if (this.listening) {
      while (this.index < this.steps.length && this.steps[this.index].time <= next) this.index++;
    } else if (step) {
      this.time = Math.min(next, Math.max(this.time, step.time));
      return;
    }
    this.time = next;
    if (this.time < this.end) return;
    if (!this.loop) {
      this.finished = true;
      return;
    }
    if (this.auto && this.lapComplete && this.steps.length) this.speed = nextSpeed(this.speed, this.lapErrors);
    if (this.steps.length) this.onLap?.(this.lapComplete);
    this.lapErrors = 0;
    this.lapComplete = true;
    this.dirty = false;
    this.index = 0;
    this.from = this.start;
    this.time = this.start - LEAD_IN;
  }

  press(midi: number): PressResult {
    const step = this.steps[this.index];
    if (this.finished || this.paused || this.listening || !step) return 'ignored';

    if (step.notes.some((n) => n.midi === midi)) {
      if (this.done.has(midi)) return 'ignored';
      if (this.freeTempo) this.time = Math.max(this.time, step.time);
      else if ((step.time - this.time) / this.speed > EARLY) return 'early';
      this.done.add(midi);
      this.hits++;
      if (this.pending().length === 0) this.completeStep(step);
      return 'hit';
    }
    if (this.playedByOtherHand(midi)) return 'ignored';

    this.errors++;
    this.lapErrors++;
    this.stepErrors++;
    this.measureErrors.set(step.measure, (this.measureErrors.get(step.measure) ?? 0) + 1);
    if (!this.dirty) this.onMeasure?.(step.measure, false);
    this.dirty = true;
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
    if (this.steps[this.index]?.measure === step.measure) return;
    if (!this.dirty && this.wholeMeasure(step.measure)) this.onMeasure?.(step.measure, true);
    this.dirty = false;
  }

  /** True si se piden todas las notas del compás: con una sola mano puede faltar la otra. */
  private wholeMeasure(measure: number): boolean {
    return this.song.notes.every(
      (n) => !onKeyboard(n.midi) || measureAt(this.song, n.start) !== measure || this.required(n),
    );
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
