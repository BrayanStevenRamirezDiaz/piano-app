/** Portada de una canción: un dibujo hecho con sus primeras notas. */
import type { Hand, Song } from '../songs/model';
import { svg } from './icons';
import { COLOR, HAND_COLOR } from './theme';

const NOTES = 24;
/** Lado de la portada y margen interior, en unidades del dibujo. */
const SIZE = 48;
const PAD = 5;
const MIN_SIDE = 3;
/** Teclas que caben como mínimo a lo ancho, para que pocas notas no salgan gigantes. */
const MIN_KEYS = 12;

export interface CoverBar {
  x: number;
  y: number;
  w: number;
  h: number;
  hand: Hand;
}

/** Barras como en la práctica: las agudas a la derecha y la primera abajo. */
export function coverBars(song: Song, size: number): CoverBar[] {
  const notes = [...song.notes].sort((a, b) => a.start - b.start || a.midi - b.midi).slice(0, NOTES);
  if (notes.length === 0) return [];

  const low = Math.min(...notes.map((n) => n.midi));
  const high = Math.max(...notes.map((n) => n.midi));
  const keys = Math.max(high - low + 1, MIN_KEYS);
  const empty = (keys - (high - low + 1)) / 2;
  const pad = (size * PAD) / SIZE;
  const min = (size * MIN_SIDE) / SIZE;
  const room = size - 2 * pad;
  const column = room / keys;
  const w = Math.max(column, min);
  const first = notes[0].start;
  const span = Math.max(...notes.map((n) => n.start + n.duration)) - first || 1;

  return notes.map((note) => {
    const bottom = size - pad - ((note.start - first) / span) * room;
    const y = Math.max(pad, bottom - Math.max((note.duration / span) * room, min));
    return {
      x: Math.min(pad + (note.midi - low + empty) * column, size - pad - w),
      y,
      w,
      h: Math.max(bottom - y, min),
      hand: note.hand,
    };
  });
}

export function cover(song: Song): SVGSVGElement {
  return svg(
    'svg',
    { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'cover', 'aria-hidden': 'true' },
    svg('rect', { width: SIZE, height: SIZE, rx: 10, fill: COLOR.lane }),
    ...coverBars(song, SIZE).map((bar) =>
      svg('rect', {
        x: bar.x,
        y: bar.y,
        width: bar.w,
        height: bar.h,
        rx: HAND_COLOR[bar.hand].radius && bar.w / 2,
        fill: HAND_COLOR[bar.hand].color,
      }),
    ),
  );
}
