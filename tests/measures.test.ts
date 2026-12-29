import { describe, expect, it } from 'vitest';
import { Practice, type HandChoice, type Loop } from '../src/practice/engine';
import type { Note, Song } from '../src/songs/model';

const note = (midi: number, start: number, hand: Note['hand'] = 'right'): Note => ({ midi, start, duration: 0.5, hand });
/** Tres compases de 2 segundos: el segundo tiene las dos manos. */
const SONG: Song = {
  id: 't',
  title: 't',
  notes: [note(60, 0), note(62, 1), note(64, 2), note(48, 3, 'left'), note(65, 4)],
  measures: [0, 2, 4],
};

function start(hand: HandChoice = 'both', loop: Loop | null = null) {
  const practice = new Practice(SONG, hand, loop);
  const done: [number, boolean][] = [];
  practice.onMeasure = (measure, clean) => done.push([measure, clean]);
  /** Deja llegar la siguiente nota y la toca. */
  const play = (midi: number) => {
    practice.advance(10);
    return practice.press(midi);
  };
  return { practice, done, play };
}

describe('compases limpios', () => {
  it('avisa al terminar cada compás sin errores', () => {
    const { done, play } = start();
    play(60);
    expect(done).toEqual([]);
    [62, 64, 48, 65].forEach(play);
    expect(done).toEqual([[0, true], [1, true], [2, true]]);
  });

  it('un error marca el compás una sola vez', () => {
    const { done, play } = start();
    [61, 63, 60, 62, 64].forEach(play);
    expect(done).toEqual([[0, false]]);
  });

  it('saltar no cuenta lo saltado ni arrastra errores', () => {
    const { practice, done, play } = start();
    play(61);
    practice.seek(2);
    play(65);
    expect(done).toEqual([[0, false], [2, true]]);
    practice.seek(0);
    [60, 62].forEach(play);
    expect(done.at(-1)).toEqual([0, true]);
  });

  it('con una sola mano no queda limpio un compás que tiene notas de la otra', () => {
    const { done, play } = start('right');
    [60, 62, 64, 65].forEach(play);
    expect(done).toEqual([[0, true], [2, true]]);
  });

  it('escuchar no cuenta', () => {
    const { practice, done } = start();
    practice.listening = true;
    practice.advance(30);
    expect(done).toEqual([]);
  });

  it('cada vuelta del tramo que se repite cuenta por separado', () => {
    const { practice, done, play } = start('both', { from: 0, to: 0 });
    [61, 60, 62].forEach(play);
    practice.advance(10);
    [60, 62].forEach(play);
    expect(done).toEqual([[0, false], [0, true]]);
  });
});
