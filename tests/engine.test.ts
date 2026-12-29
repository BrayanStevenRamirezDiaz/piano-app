import { describe, expect, it } from 'vitest';
import { Practice } from '../src/practice/engine';
import { DEMO } from '../src/songs/demo';
import type { Note, Song } from '../src/songs/model';

const note = (midi: number, start: number, hand: Note['hand'] = 'right'): Note => ({ midi, start, duration: 0.5, hand });
const song = (notes: Note[], measures = [0]): Song => ({ id: 't', title: 't', notes, measures });
/** Deja correr la canción hasta que se detenga o termine. */
const run = (p: Practice) => p.advance(10);

describe('modo de espera', () => {
  it('se detiene en la nota y no avanza con una tecla equivocada', () => {
    const p = new Practice(song([note(60, 1), note(62, 2)]));
    run(p);
    expect(p.time).toBe(1);
    expect(p.press(61)).toBe('wrong');
    run(p);
    expect(p.time).toBe(1);
    expect(p.press(60)).toBe('hit');
    run(p);
    expect(p.time).toBe(2);
    expect(p.errors).toBe(1);
  });

  it('pide todas las notas de un acorde, aunque se toquen una a una', () => {
    const p = new Practice(song([note(60, 1), note(64, 1.02), note(48, 1, 'left')]));
    run(p);
    p.press(60);
    p.press(64);
    expect(p.pending()).toEqual([{ midi: 48, hand: 'left' }]);
    expect(p.press(60)).toBe('ignored');
    p.press(48);
    expect(p.pending()).toEqual([]);
  });

  it('exige una pulsación nueva para una nota repetida', () => {
    const p = new Practice(song([note(60, 1), note(60, 2)]));
    run(p);
    p.press(60);
    run(p);
    expect(p.time).toBe(2);
    expect(p.waiting).toBe(true);
  });

  it('acepta una pulsación un poco adelantada, pero no muy temprana', () => {
    const p = new Practice(song([note(60, 1)]));
    p.advance(2); // de -1.5 a 0.5
    expect(p.press(60)).toBe('early');
    p.advance(0.4);
    expect(p.press(60)).toBe('hit');
    expect(p.errors).toBe(0);
  });

  it('con una sola mano no pide ni castiga la otra', () => {
    const p = new Practice(song([note(48, 1, 'left'), note(60, 1)]), 'right');
    run(p);
    expect(p.pending()).toEqual([{ midi: 60, hand: 'right' }]);
    expect(p.press(48)).toBe('ignored');
    expect(p.press(60)).toBe('hit');
  });

  it('no exige notas que no existen en 61 teclas', () => {
    const p = new Practice(song([note(30, 1), note(60, 2)]));
    run(p);
    expect(p.time).toBe(2);
  });

  it('la velocidad cambia cuánto avanza', () => {
    const p = new Practice(song([note(60, 5)]));
    p.speed = 0.5;
    p.advance(1);
    expect(p.time).toBe(-1);
  });

  it('repite el tramo elegido', () => {
    const p = new Practice(song([note(60, 0), note(62, 2), note(64, 4)], [0, 2, 4]), 'both', { from: 1, to: 1 });
    run(p);
    expect(p.pending()[0].midi).toBe(62);
    p.press(62);
    run(p); // llega al final del compás y vuelve
    expect(p.finished).toBe(false);
    expect(p.pending()[0].midi).toBe(62);
    expect(p.time).toBeCloseTo(0.5);
  });

  it('en pausa no avanza ni cuenta pulsaciones, y luego sigue', () => {
    const p = new Practice(song([note(60, 1)]));
    p.advance(1);
    p.paused = true;
    p.advance(10);
    expect(p.time).toBeCloseTo(-0.5);
    run(p);
    expect(p.press(61)).toBe('ignored');
    expect(p.press(60)).toBe('ignored');
    expect([p.hits, p.errors]).toEqual([0, 0]);
    p.paused = false;
    run(p);
    expect(p.press(60)).toBe('hit');
  });

  it('termina y resume aciertos y compases difíciles', () => {
    const p = new Practice(song([note(60, 0), note(48, 2, 'left')], [0, 2]));
    run(p);
    p.press(60);
    run(p);
    p.press(50);
    p.press(48);
    run(p);
    expect(p.finished).toBe(true);
    expect(p.results()).toEqual({ percent: 50, right: 100, left: 0, errors: 1, hardest: [1] });
  });

  it('la canción de ejemplo se puede terminar entera', () => {
    const p = new Practice(DEMO);
    for (let i = 0; i < 200 && !p.finished; i++) {
      run(p);
      for (const target of p.pending()) p.press(target.midi);
    }
    expect(p.finished).toBe(true);
    expect(p.results().percent).toBe(100);
  });
});
