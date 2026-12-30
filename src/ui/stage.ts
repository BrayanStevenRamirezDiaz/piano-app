/** El lienzo de tocar: notas que caen, teclado, destellos y chispas. Lo usan la práctica y la Escuela. */
import type { Practice } from '../practice/engine';
import type { Note, Song } from '../songs/model';
import { drawFlash, drawNotes } from './fallingNotes';
import { drawKeyboard } from './keyboard';
import { KEY_SIZES, keyAt, viewFor, WHITE_KEYS, type View } from './layout';
import { Sparks } from './sparks';
import { spacing, type Bar, type Spacing } from './spacing';

/** Milisegundos que dura el color de una tecla acertada o equivocada. */
const FLASH = 260;

type KeySize = (typeof KEY_SIZES)[number];

export interface Frame {
  /** Null en los juegos de memoria: solo se ve el teclado. */
  practice: Practice | null;
  /** Teclas ya pintadas; los destellos van encima. */
  colors: Map<number, string>;
  names: boolean;
  fingers: Map<Note, number> | null;
  /** Al escuchar, las notas que suenan: los dedos del teclado salen de ellas. */
  sounding: Note[] | null;
  keyHeight: number;
  /** False con movimiento reducido. */
  flashes: boolean;
  /** Ayudas quitadas (teclas que se apagan). Sin esto se ve todo. */
  aids?: { lights: boolean; notes: boolean; keys: boolean };
}
const ALL_AIDS = { lights: true, notes: true, keys: true };

export function createStage(canvas: HTMLCanvasElement) {
  const flashes = new Map<number, { color: string; until: number; hit: boolean }>();
  const sparks = new Sparks();
  let view: View | null = null;
  let falling: Spacing | null = null;
  /** Con el teclado quitado, tampoco se puede tocar. */
  let keysShown = true;

  const keyboardHeight = (size: KeySize) => Math.min(size.max, canvas.clientHeight * size.share);

  /** Acerca poco a poco la vista a las notas que vienen. */
  function follow(practice: Practice, size: KeySize, seconds: number) {
    const song: Song = practice.song;
    const soon = song.notes
      .filter((n) => practice.required(n) && n.start + n.duration >= practice.time - 0.3 && n.start <= practice.time + size.ahead)
      .map((n) => n.midi);
    const target = viewFor([...soon, ...practice.pending().map((t) => t.midi)], size.minSpan);
    if (!view) view = target ?? { left: 0, right: WHITE_KEYS };
    else if (target) {
      const ease = 1 - Math.exp(-seconds * 4);
      view = { left: view.left + (target.left - view.left) * ease, right: view.right + (target.right - view.right) * ease };
    }
  }

  function draw(now: number, frame: Frame) {
    const ratio = window.devicePixelRatio || 1;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const { practice, colors, names, fingers, sounding, keyHeight, aids = ALL_AIDS } = frame;
    keysShown = aids.keys;
    for (const [midi, flash] of flashes) {
      if (flash.until < now) flashes.delete(midi);
      else colors.set(midi, flash.color);
    }
    const lane = height - keyHeight;
    let bars: Bar[] = [];
    if (practice && aids.notes) {
      // Solo se recalcula al empezar otra práctica o al cambiar el alto del carril.
      if (falling?.practice !== practice || falling.height !== lane) falling = spacing(practice, lane);
      bars = drawNotes(ctx, falling, view!, width, names, fingers);
    }
    if (!aids.keys) return;
    const keyFingers = new Map<number, number>();
    // El número sobre la tecla diría cuál es: sin luces, tampoco.
    for (const note of aids.lights ? (sounding ?? bars.filter((b) => b.state === 'ahora').map((b) => b.note)) : []) {
      const finger = fingers?.get(note);
      if (finger) keyFingers.set(note.midi, finger);
    }
    if (frame.flashes) {
      for (const [midi, flash] of flashes) {
        if (flash.hit) drawFlash(ctx, view!, width, lane, midi, Math.min(1, (flash.until - now) / FLASH));
      }
    }
    drawKeyboard(ctx, view!, width, lane, height - lane, colors, names, keyFingers);
    sparks.draw(ctx, view!, width, lane - 3);
  }

  /** Tocar las teclas dibujadas. `lifted` es true si el dedo se levantó (no solo salió). */
  function touchKeys(touch: {
    height: () => number;
    press: (midi: number) => void;
    lift: (midi: number, lifted: boolean) => void;
    /** True si este toque se usa para otra cosa. */
    blocked?: () => boolean;
  }) {
    const pointers = new Map<number, number>();
    canvas.onpointerdown = (event) => {
      if (touch.blocked?.()) return;
      const box = canvas.getBoundingClientRect();
      const keys = touch.height();
      const top = box.height - keys;
      const y = event.clientY - box.top;
      if (!view || !keysShown || y < top) return;
      const x = view.left + ((event.clientX - box.left) / box.width) * (view.right - view.left);
      const midi = keyAt(x, (y - top) / keys);
      if (midi === null) return;
      pointers.set(event.pointerId, midi);
      touch.press(midi);
    };
    canvas.onpointerup = canvas.onpointercancel = canvas.onpointerleave = (event) => {
      const midi = pointers.get(event.pointerId);
      if (midi !== undefined) touch.lift(midi, event.type === 'pointerup');
      pointers.delete(event.pointerId);
    };
  }

  return {
    sparks,
    keyboardHeight,
    follow,
    draw,
    touchKeys,
    /** Deja a la vista el tramo de esas teclas. */
    look(midis: number[], minSpan: number) {
      view = viewFor(midis, minSpan);
    },
    flash(midi: number, color: string, hit: boolean) {
      flashes.set(midi, { color, until: performance.now() + FLASH, hit });
    },
    clearFlashes: () => flashes.clear(),
    /** La próxima vez salta a las notas sin animarlo. */
    resetView() {
      view = null;
    },
  };
}
