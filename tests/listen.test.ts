import { describe, expect, it } from 'vitest';
import { Practice } from '../src/practice/engine';
import { soundingNotes, startingNotes } from '../src/practice/listen';
import type { Note, Song } from '../src/songs/model';

const note = (midi: number, start: number, duration = 0.5): Note => ({ midi, start, duration, hand: 'right' });
const SONG: Song = { id: 't', title: 't', notes: [note(60, 0), note(62, 2), note(64, 4)], measures: [0, 2, 4] };
const listening = (loop: { from: number; to: number } | null = null) => {
  const p = new Practice(SONG, 'both', loop);
  p.listening = true;
  return p;
};

describe('escuchar', () => {
  it('avanza sola hasta el final, sin esperar ni sumar puntaje', () => {
    const p = listening();
    p.advance(3.6); // de -1.5 a 2.1
    expect(p.time).toBeCloseTo(2.1);
    expect(p.waiting).toBe(false);
    expect(p.currentStep).toBe(2);
    expect(p.press(64)).toBe('ignored');
    expect([p.hits, p.errors]).toEqual([0, 0]);
    p.advance(10);
    expect(p.finished).toBe(true);
  });

  it('respeta la pausa y repite el tramo', () => {
    const p = listening({ from: 1, to: 1 });
    p.paused = true;
    p.advance(10);
    expect(p.time).toBeCloseTo(0.5);
    p.paused = false;
    p.advance(10);
    expect(p.finished).toBe(false);
    expect(p.time).toBeCloseTo(0.5);
    expect(p.currentStep).toBe(0);
  });

  it('da las notas que empiezan entre dos cuadros, una sola vez y dentro del tramo', () => {
    const all = { start: 0, end: 4.5 };
    expect(startingNotes(SONG.notes, -0.1, 0, all).map((n) => n.midi)).toEqual([60]);
    expect(startingNotes(SONG.notes, 0, 1.9, all)).toEqual([]);
    expect(startingNotes(SONG.notes, -1, 9, { start: 2, end: 4 }).map((n) => n.midi)).toEqual([62]);
  });

  it('dice qué notas están sonando', () => {
    const all = { start: 0, end: 4.5 };
    expect(soundingNotes(SONG.notes, 2.2, all).map((n) => n.midi)).toEqual([62]);
    expect(soundingNotes(SONG.notes, 2.6, all)).toEqual([]);
  });
});
