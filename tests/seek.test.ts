import { describe, expect, it } from 'vitest';
import { nextSpeed, Practice } from '../src/practice/engine';
import type { Note, Song } from '../src/songs/model';

const note = (midi: number, start: number): Note => ({ midi, start, duration: 0.5, hand: 'right' });
/** Cuatro compases de 2 segundos, con una nota al empezar cada uno. */
const SONG: Song = { id: 't', title: 't', notes: [note(60, 0), note(62, 2), note(64, 4), note(65, 6)], measures: [0, 2, 4, 6] };
const run = (p: Practice) => p.advance(30);
const playStep = (p: Practice) => {
  for (const target of p.pending()) p.press(target.midi);
};
/** Toca el paso y deja que la canción siga hasta el próximo (o dé la vuelta). */
const next = (p: Practice) => {
  run(p);
  playStep(p);
};

describe('ir a un compás', () => {
  it('pide la primera nota de ese compás, con un momento para prepararse', () => {
    const p = new Practice(SONG);
    expect(p.seek(2)).toBe(true);
    expect(p.measure).toBe(2);
    expect(p.time).toBeCloseTo(2.5);
    run(p);
    expect(p.time).toBe(4);
    expect(p.pending()[0].midi).toBe(64);
  });

  it('olvida el acorde a medias y puede volver atrás', () => {
    const p = new Practice(SONG);
    next(p);
    next(p);
    p.seek(0);
    expect(p.currentStep).toBe(0);
    expect(p.hits).toBe(2);
    run(p);
    expect(p.pending()[0].midi).toBe(60);
  });

  it('una vuelta con saltos no guarda puntaje', () => {
    const p = new Practice(SONG);
    expect(p.savesScore).toBe(true);
    p.seek(1);
    expect(p.savesScore).toBe(false);
  });

  it('tampoco guardan puntaje una sola mano ni un tramo', () => {
    expect(new Practice(SONG, 'right').savesScore).toBe(false);
    expect(new Practice(SONG, 'both', { from: 0, to: 1 }).savesScore).toBe(false);
  });

  it('no sale del tramo que se repite', () => {
    const p = new Practice(SONG, 'both', { from: 1, to: 2 });
    expect(p.seek(3)).toBe(false);
    expect(p.seek(0)).toBe(false);
    expect(p.measure).toBe(1);
    expect(p.seek(2)).toBe(true);
    run(p);
    expect(p.pending()[0].midi).toBe(64);
  });

  it('no se pasa de los compases de la canción', () => {
    const p = new Practice(SONG);
    p.seek(99);
    expect(p.measure).toBe(3);
    p.seek(-4);
    expect(p.measure).toBe(0);
  });
});

describe('velocidad automática', () => {
  it('sube solo después de una vuelta sin errores', () => {
    expect(nextSpeed(0.5, 0)).toBe(0.75);
    expect(nextSpeed(0.75, 0)).toBe(1);
    expect(nextSpeed(1, 0)).toBe(1);
    expect(nextSpeed(0.5, 1)).toBe(0.5);
  });

  const looping = () => {
    const p = new Practice(SONG, 'both', { from: 1, to: 2 });
    p.auto = true;
    p.speed = 0.5;
    return p;
  };
  /** Toca las dos notas del tramo y deja que dé la vuelta. */
  const lap = (p: Practice) => {
    next(p);
    next(p);
    run(p);
  };

  it('50%, 75% y 100% con vueltas limpias', () => {
    const p = looping();
    const speeds = [0, 1, 2].map(() => (lap(p), p.speed));
    expect(speeds).toEqual([0.75, 1, 1]);
  });

  it('con un error se queda, y sube en la siguiente vuelta limpia', () => {
    const p = looping();
    run(p);
    p.press(61);
    lap(p);
    expect(p.speed).toBe(0.5);
    lap(p);
    expect(p.speed).toBe(0.75);
  });

  it('una vuelta saltada no cuenta; desde el principio del tramo, sí', () => {
    const p = looping();
    p.seek(2);
    next(p);
    run(p);
    expect(p.speed).toBe(0.5);
    p.seek(1);
    lap(p);
    expect(p.speed).toBe(0.75);
  });

  it('apagada no cambia la velocidad', () => {
    const p = looping();
    p.auto = false;
    lap(p);
    expect(p.speed).toBe(0.5);
  });
});
