import { describe, expect, it } from 'vitest';
import { Preview, PREVIEW_SECONDS } from '../src/practice/preview';
import type { Note } from '../src/songs/model';

const note = (start: number, duration = 0.5): Note => ({ midi: 60, start, duration, hand: 'right' });

function run(notes: Note[]) {
  const played: number[][] = [];
  const preview = new Preview(notes, (midi, seconds) => played.push([midi, seconds]));
  let steps = 0;
  while (preview.step(0.1, 0) && steps < 1000) steps++;
  return { played, seconds: (steps + 1) * 0.1 };
}

describe('oír un trozo', () => {
  it('suena cada nota una vez, desde la primera, y para a los 10 segundos', () => {
    const { played, seconds } = run([note(3), note(4), note(3 + PREVIEW_SECONDS + 1)]);
    expect(played).toHaveLength(2);
    expect(seconds).toBeCloseTo(PREVIEW_SECONDS, 0);
  });

  it('una nota larga no pasa del final del trozo', () => {
    expect(run([note(0, 60)]).played).toEqual([[60, PREVIEW_SECONDS]]);
  });

  it('una canción corta termina con su última nota', () => {
    expect(run([note(0), note(1)]).seconds).toBeLessThan(2);
  });

  it('sin notas termina enseguida', () => {
    expect(run([]).played).toEqual([]);
  });
});
