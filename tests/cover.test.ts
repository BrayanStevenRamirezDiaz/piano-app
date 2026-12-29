import { describe, expect, it } from 'vitest';
import { DEMO } from '../src/songs/demo';
import type { Note, Song } from '../src/songs/model';
import { coverBars } from '../src/ui/cover';

const note = (midi: number, start: number, hand: Note['hand'] = 'right'): Note => ({ midi, start, duration: 0.5, hand });
const song = (notes: Note[]): Song => ({ id: 't', title: 't', notes, measures: [0] });

describe('portada con las notas de la canción', () => {
  it('pone las agudas a la derecha y las que vienen después más arriba', () => {
    const [first, second] = coverBars(song([note(64, 1), note(60, 0, 'left')]), 48);
    expect(first.hand).toBe('left');
    expect(second.x).toBeGreaterThan(first.x);
    expect(second.y).toBeLessThan(first.y);
  });

  it('no se sale del cuadro, ni con notas muy separadas', () => {
    for (const notes of [DEMO.notes, [note(36, 0), note(96, 100)], [note(60, 0)]]) {
      for (const bar of coverBars(song(notes), 48)) {
        expect(bar.x).toBeGreaterThanOrEqual(0);
        expect(bar.y).toBeGreaterThanOrEqual(0);
        expect(bar.x + bar.w).toBeLessThanOrEqual(48);
        expect(bar.y + bar.h).toBeLessThanOrEqual(48);
        expect(bar.w).toBeGreaterThan(0);
        expect(bar.h).toBeGreaterThan(0);
      }
    }
  });

  it('usa solo el comienzo de la canción', () => {
    const notes = Array.from({ length: 200 }, (_, i) => note(60 + (i % 5), i));
    expect(coverBars(song(notes), 48)).toHaveLength(24);
  });

  it('sin notas queda vacía', () => {
    expect(coverBars(song([]), 48)).toEqual([]);
  });
});
