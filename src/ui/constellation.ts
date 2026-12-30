/** Cada canción es una constelación hecha con sus notas: una estrella por cada grupo de compases. */
import { measureAt, onKeyboard, type Note, type Song } from '../songs/model';
import { svg } from './icons';
import { COLOR, SONG_COLORS } from './theme';

export const MAX_STARS = 12;
/** El dibujo mide 100 × 100; este es el margen que queda libre. */
const PAD_X = 12;
const PAD_Y = 18;

export interface Star {
  x: number;
  y: number;
  /** Compases (desde 0) que representa. */
  measures: number[];
}

const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Más a la derecha lo que viene después y más arriba cuanto más aguda la melodía. */
export function constellation(song: Song): Star[] {
  // Los mismos compases que cuentan para el dominio: los que tienen notas del teclado.
  const byMeasure = new Map<number, Note[]>();
  for (const note of song.notes) {
    if (!onKeyboard(note.midi)) continue;
    const measure = measureAt(song, note.start);
    const list = byMeasure.get(measure);
    if (list) list.push(note);
    else byMeasure.set(measure, [note]);
  }
  const measures = [...byMeasure.keys()].sort((a, b) => a - b);
  const count = Math.min(MAX_STARS, measures.length);
  const groups = Array.from({ length: count }, (_, i) =>
    measures.slice(Math.floor((i * measures.length) / count), Math.floor(((i + 1) * measures.length) / count)),
  );
  const pitches = groups.map((group) => {
    const notes = group.flatMap((m) => byMeasure.get(m)!);
    const melody = notes.filter((n) => n.hand === 'right');
    return average((melody.length ? melody : notes).map((n) => n.midi));
  });
  const low = Math.min(...pitches);
  const range = Math.max(...pitches) - low;

  return groups.map((group, i) => ({
    x: count === 1 ? 50 : PAD_X + (i * (100 - 2 * PAD_X)) / (count - 1),
    y: range ? 100 - PAD_Y - ((pitches[i] - low) / range) * (100 - 2 * PAD_Y) : 50,
    measures: group,
  }));
}

/** Se enciende cuando todos sus compases salieron sin errores. */
export function litStars(stars: Star[], clean: number[]): boolean[] {
  const done = new Set(clean);
  return stars.map((star) => star.measures.every((m) => done.has(m)));
}

/** Las que se encendieron entre un momento y otro. */
export function newStars(stars: Star[], before: number[], after: number[]): boolean[] {
  const was = litStars(stars, before);
  return litStars(stars, after).map((lit, i) => lit && !was[i]);
}

const hash = (text: string) => [...text].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);

export const songColor = (id: string) => SONG_COLORS[hash(id) % SONG_COLORS.length];

/** Estrella de cuatro puntas. */
export const spark = (x: number, y: number, r: number) =>
  `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;

/** `before`: compases limpios de antes; las estrellas encendidas desde entonces se resaltan. */
export function constellationSvg(song: Song, clean: number[], before?: number[]): SVGSVGElement {
  const stars = constellation(song);
  const lit = litStars(stars, clean);
  const fresh = before && newStars(stars, before, clean);
  const color = songColor(song.id);
  let seed = hash(song.id);
  const random = () => (seed = (seed * 48271) % 2147483647 || 1) % 100;

  return svg(
    'svg',
    { viewBox: '0 0 100 100', class: 'sky', 'aria-hidden': 'true' },
    // Polvo de estrellas de fondo, igual cada vez para la misma canción.
    ...Array.from({ length: 14 }, () => svg('circle', { cx: random(), cy: random(), r: 0.6, fill: COLOR.muted, opacity: 0.45 })),
    ...stars.slice(1).map((star, i) => {
      const both = lit[i] && lit[i + 1];
      return svg('line', {
        x1: stars[i].x,
        y1: stars[i].y,
        x2: star.x,
        y2: star.y,
        stroke: both ? COLOR.gold : color,
        'stroke-width': 1.2,
        opacity: both ? 0.8 : 0.45,
      });
    }),
    // Encendida o apagada cambia también la forma, no solo el color.
    ...stars.flatMap(({ x, y }, i) =>
      lit[i]
        ? [
            svg('circle', { cx: x, cy: y, r: 7, fill: COLOR.gold, opacity: 0.2 }),
            svg('path', { d: spark(x, y, 8), fill: COLOR.gold }),
            // La nueva lleva además un anillo, para que no dependa solo del color.
            ...(fresh?.[i]
              ? [svg('circle', { class: 'fresh', cx: x, cy: y, r: 10, fill: 'none', stroke: COLOR.white, 'stroke-width': 1.2 })]
              : []),
          ]
        : [svg('circle', { cx: x, cy: y, r: 2.8, fill: color })],
    ),
  );
}
