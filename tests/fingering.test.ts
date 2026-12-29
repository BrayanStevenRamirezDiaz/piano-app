import { describe, expect, it } from 'vitest';
import { fingering } from '../src/practice/fingering';
import { isBlackKey } from '../src/midi/notes';
import type { Hand, Note } from '../src/songs/model';

/** Una nota detrás de otra; un arreglo dentro es un acorde. */
const line = (steps: (number | number[])[], hand: Hand = 'right'): Note[] =>
  steps.flatMap((step, i) => [step].flat().map((midi) => ({ midi, start: i * 0.5, duration: 0.4, hand })));
const fingersOf = (notes: Note[]) => {
  const fingers = fingering(notes);
  return notes.map((n) => fingers.get(n));
};

describe('números de dedos', () => {
  it('cinco notas seguidas: un dedo para cada una, con el pulgar abajo en la derecha', () => {
    expect(fingersOf(line([60, 62, 64, 65, 67]))).toEqual([1, 2, 3, 4, 5]);
  });

  it('en la izquierda el pulgar va del lado agudo', () => {
    expect(fingersOf(line([48, 50, 52, 53, 55], 'left'))).toEqual([5, 4, 3, 2, 1]);
  });

  it('pasa el pulgar en la escala de Do', () => {
    expect(fingersOf(line([60, 62, 64, 65, 67, 69, 71, 72]))).toEqual([1, 2, 3, 1, 2, 3, 4, 5]);
  });

  it('da dedos distintos y ordenados a los acordes', () => {
    expect(fingersOf(line([[60, 64, 67]]))).toEqual([1, 3, 5]);
    expect(fingersOf(line([[48, 52, 55]], 'left'))).toEqual([5, 3, 1]);
  });

  it('evita el pulgar y el meñique en las teclas negras', () => {
    const notes = line([61, 63, 66]);
    fingersOf(notes).forEach((finger, i) => {
      expect(isBlackKey(notes[i].midi)).toBe(true);
      expect([2, 3, 4]).toContain(finger);
    });
  });

  it('no inventa dedos para más de cinco notas a la vez', () => {
    expect(fingersOf(line([[60, 62, 64, 65, 67, 69]]))).toEqual(Array(6).fill(undefined));
  });

  it('es rápido con canciones largas', () => {
    const notes = [
      ...line(Array.from({ length: 4000 }, (_, i) => 60 + ((i * 7) % 24))),
      ...line(Array.from({ length: 2000 }, (_, i) => [36 + (i % 5), 40 + (i % 5), 43 + (i % 5)]), 'left'),
    ];
    const started = performance.now();
    expect(fingering(notes).size).toBe(10000);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
