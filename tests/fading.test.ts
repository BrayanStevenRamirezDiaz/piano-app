import { describe, expect, it } from 'vitest';
import { Practice } from '../src/practice/engine';
import { aids, fadeLap, fadeWrong, START_FADE } from '../src/school/fading';
import type { Song } from '../src/songs/model';

const lap = (fade = START_FADE, errors = 0) => {
  for (let i = 0; i < errors; i++) fade = fadeWrong(fade);
  return fadeLap(fade);
};

describe('teclas que se apagan', () => {
  it('cada vuelta limpia quita una ayuda, hasta tocar de memoria', () => {
    let fade = START_FADE;
    for (const level of [1, 2, 3, 3]) expect((fade = lap(fade)).level).toBe(level);
  });

  it('una vuelta con fallos devuelve una sola ayuda', () => {
    const at2 = { level: 2, errors: 0 };
    expect(lap(at2, 1)).toEqual({ level: 1, errors: 0 });
    // Con muchos fallos la ayuda vuelve ya, para no quedarse atascado, y al final no baja otra.
    const stuck = fadeWrong(fadeWrong(fadeWrong(at2)));
    expect(stuck.level).toBe(1);
    expect(fadeWrong(stuck).level).toBe(1);
    expect(fadeLap(stuck)).toEqual({ level: 1, errors: 0 });
    expect(lap(START_FADE, 1).level).toBe(0);
  });

  it('quita nombres, luego luces, y al final notas y teclado', () => {
    expect(aids(0, false)).toEqual({ names: true, lights: true, notes: true, keys: true });
    expect(aids(1, false)).toEqual({ names: false, lights: true, notes: true, keys: true });
    expect(aids(2, false)).toEqual({ names: false, lights: false, notes: true, keys: true });
    expect(aids(3, false)).toEqual({ names: false, lights: false, notes: false, keys: false });
  });

  it('sin piano el teclado de la pantalla se queda, para poder tocar', () => {
    expect(aids(3, true).keys).toBe(true);
  });
});

describe('aviso de cada vuelta de un tramo', () => {
  const SONG: Song = { id: 't', title: 't', notes: [{ midi: 60, start: 0, duration: 0.5, hand: 'right' }], measures: [0, 2] };
  const play = (p: Practice) => {
    p.advance(30);
    p.press(60);
    p.advance(30);
  };

  it('avisa al dar la vuelta, y si estuvo completa', () => {
    const p = new Practice(SONG, 'both', { from: 0, to: 0 });
    const laps: boolean[] = [];
    p.onLap = (complete) => laps.push(complete);
    play(p);
    p.seek(0);
    play(p);
    expect(laps).toEqual([true, true]);
  });

  it('sin repetición no avisa', () => {
    const p = new Practice(SONG);
    let laps = 0;
    p.onLap = () => laps++;
    play(p);
    expect(laps).toBe(0);
  });
});
