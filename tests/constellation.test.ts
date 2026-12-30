import { describe, expect, it } from 'vitest';
import { DEMO } from '../src/songs/demo';
import type { Note, Song } from '../src/songs/model';
import { constellation, litStars, MAX_STARS, newStars, songColor } from '../src/ui/constellation';

const note = (midi: number, start: number, hand: Note['hand'] = 'right'): Note => ({ midi, start, duration: 0.5, hand });
/** Una nota por compás de un segundo. */
const song = (midis: number[]): Song => ({
  id: 't',
  title: 't',
  notes: midis.map((midi, i) => note(midi, i)),
  measures: midis.map((_, i) => i),
});

const inside = (stars: { x: number; y: number }[]) => {
  for (const { x, y } of stars) {
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThanOrEqual(100);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y).toBeLessThanOrEqual(100);
  }
};

describe('constelación de una canción', () => {
  it('sin notas no tiene estrellas', () => {
    expect(constellation({ id: 't', title: 't', notes: [], measures: [0] })).toEqual([]);
  });

  it('con una nota tiene una estrella en el centro', () => {
    expect(constellation(song([60]))).toEqual([{ x: 50, y: 50, measures: [0] }]);
  });

  it('una canción corta tiene una estrella por compás, de izquierda a derecha y las agudas arriba', () => {
    const stars = constellation(song([60, 72, 64]));
    expect(stars.map((s) => s.measures)).toEqual([[0], [1], [2]]);
    expect(stars[1].x).toBeGreaterThan(stars[0].x);
    expect(stars[2].x).toBeGreaterThan(stars[1].x);
    expect(stars[1].y).toBeLessThan(stars[2].y);
    expect(stars[2].y).toBeLessThan(stars[0].y);
    inside(stars);
  });

  it('una canción muy larga reparte todos sus compases en pocas estrellas', () => {
    const stars = constellation(song(Array.from({ length: 500 }, (_, i) => 36 + (i % 61))));
    expect(stars).toHaveLength(MAX_STARS);
    expect(stars.flatMap((s) => s.measures)).toEqual(Array.from({ length: 500 }, (_, i) => i));
    inside(stars);
  });

  it('no cuenta los compases vacíos ni las notas fuera del teclado', () => {
    const stars = constellation({ id: 't', title: 't', notes: [note(60, 0), note(20, 1), note(62, 2)], measures: [0, 1, 2, 3] });
    expect(stars.flatMap((s) => s.measures)).toEqual([0, 2]);
  });

  it('la altura sigue la melodía de la mano derecha', () => {
    const notes = [note(60, 0), note(96, 0, 'left'), note(72, 1), note(36, 1, 'left')];
    const stars = constellation({ id: 't', title: 't', notes, measures: [0, 1] });
    expect(stars[1].y).toBeLessThan(stars[0].y);
  });

  it('una estrella se enciende solo con todos sus compases limpios', () => {
    const stars = constellation(song(Array.from({ length: 24 }, () => 60)));
    expect(stars[0].measures).toEqual([0, 1]);
    expect(litStars(stars, [0]).some(Boolean)).toBe(false);
    expect(litStars(stars, [0, 1, 3]).filter(Boolean)).toHaveLength(1);
    expect(litStars(constellation(DEMO), DEMO.measures.map((_, i) => i)).every(Boolean)).toBe(true);
  });

  it('cada canción tiene siempre el mismo color', () => {
    expect(songColor('abc')).toBe(songColor('abc'));
    expect(new Set(['a', 'b', 'c', 'd', 'e', 'f'].map(songColor)).size).toBeGreaterThan(1);
  });
});

describe('estrellas nuevas', () => {
  const stars = [
    { x: 0, y: 0, measures: [0] },
    { x: 1, y: 0, measures: [1, 2] },
    { x: 2, y: 0, measures: [3] },
  ];

  it('son las que se encendieron en esta vuelta', () => {
    expect(newStars(stars, [0], [0, 1, 2])).toEqual([false, true, false]);
    expect(newStars(stars, [], [])).toEqual([false, false, false]);
  });
});
