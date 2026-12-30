import { describe, expect, it } from 'vitest';
import { Practice } from '../src/practice/engine';
import { fingering } from '../src/practice/fingering';
import { createRound, drillById, drillDone, DRILLS, drillSong, stageKey, type StageId } from '../src/school/drills';
import { CHECKED, degrees, expandHanon, HANON } from '../src/school/hanon';
import { passLesson, withTempo } from '../src/school/store';
import { onKeyboard, type Song } from '../src/songs/model';

const keys = (id: string, stage: StageId, hand: 'right' | 'left') =>
  drillSong(drillById(id)!, stage, 60).notes.filter((n) => n.hand === hand);

describe('Hanon', () => {
  it('son 20 patrones de ocho notas con sus dedos', () => {
    expect(HANON.map((h) => h.n)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    for (const h of HANON) {
      expect(degrees(h.up)).toHaveLength(8);
      expect(degrees(h.down)).toHaveLength(8);
      for (const fingers of [h.rh, h.lh]) expect(fingers).toMatch(/^[1-5]{8}$/);
    }
  });

  it('el primero sube, baja y termina en Do', () => {
    const notes = expandHanon(HANON[0], 'right', 1);
    expect(notes).toHaveLength(7 * 8 + 8 * 8 + 1);
    expect(notes.slice(0, 8).map((n) => n.degree)).toEqual([0, 2, 3, 4, 5, 4, 3, 2]);
    expect(notes.slice(56, 64).map((n) => n.degree)).toEqual([11, 9, 8, 7, 6, 7, 8, 9]);
    expect(notes.slice(56, 64).map((n) => n.finger).join('')).toBe('54321234');
    expect(notes.at(-1)).toEqual({ degree: 0, finger: 1 });
  });
});

describe('Hanon según el libro (Schirmer)', () => {
  const bars = (n: number, hand: 'right' | 'left', octaves = 1) => {
    const notes = expandHanon(HANON[n - 1], hand, octaves);
    const bar = (part: typeof notes) => [part.map((p) => p.degree), part.map((p) => p.finger).join('')] as const;
    return { first: bar(notes.slice(0, 8)), last: bar(notes.slice(-9, -1)), notes };
  };
  const book = (text: string) => degrees(text);

  it('los veinte están comparados', () => {
    expect(CHECKED).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('primer y último compás de algunos, con sus dedos', () => {
    expect(bars(3, 'right').first).toEqual([book('C E A G F E F G'), '12543234']);
    expect(bars(3, 'right').last).toEqual([book('A E C D E F E D'), '52123432']);
    expect(bars(3, 'left').last).toEqual([book('A E C D E F E D'), '13543234']);
    expect(bars(12, 'right').first).toEqual([book('G C E D C D E C'), '51321231']);
    expect(bars(12, 'left').first[1]).toBe('15345435');
    expect(bars(17, 'right').last).toEqual([book('B F D E C D E D'), '53231232']);
    expect(bars(20, 'right').last).toEqual([book("E' C' G E G F G F"), '54213232']);
  });

  it('baja desde la misma altura a la que llegó al subir', () => {
    for (const hanon of HANON) {
      for (const octaves of [1, 2]) {
        const notes = expandHanon(hanon, 'right', octaves);
        const up = 7 * octaves * 8;
        const top = (part: typeof notes) => Math.max(...part.map((p) => p.degree));
        expect(top(notes.slice(up, up + 8)), `${hanon.n}`).toBe(top(notes.slice(0, up)));
      }
    }
  });
});

describe('ejercicios de dedos', () => {
  it('todas las etapas caben en las 61 teclas y llevan dedo', () => {
    for (const drill of DRILLS) {
      for (const stage of drill.stages) {
        const { notes } = drillSong(drill, stage, 60);
        expect(notes.length).toBeGreaterThan(0);
        const bad = notes.filter((n) => !onKeyboard(n.midi) || !(n.finger! >= 1 && n.finger! <= 5));
        expect(bad, `${drill.id} ${stage}`).toEqual([]);
      }
    }
  });

  it('cinco dedos: en espejo la izquierda baja con los mismos dedos', () => {
    const left = keys('mano', 'espejo', 'left').slice(0, 5);
    expect(left.map((n) => n.midi)).toEqual([55, 53, 52, 50, 48]);
    expect(left.map((n) => n.finger)).toEqual([1, 2, 3, 4, 5]);
    expect(keys('mano', 'paralelo', 'left').slice(0, 5).map((n) => n.finger)).toEqual([5, 4, 3, 2, 1]);
  });

  it('las escalas llevan sus alteraciones y el paso del pulgar', () => {
    const sol = keys('escala-sol', 'derecha', 'right').slice(0, 8);
    expect(sol.map((n) => n.midi)).toEqual([55, 57, 59, 60, 62, 64, 66, 67]);
    expect(sol.map((n) => n.finger).join('')).toBe('12312345');
    expect(keys('escala-fa', 'derecha', 'right')[3].midi).toBe(58);
    const two = keys('arpegio-do', 'dos', 'left').slice(0, 7);
    expect(two.map((n) => n.midi)).toEqual([48, 52, 55, 60, 64, 67, 72]);
    expect(two.map((n) => n.finger).join('')).toBe('5421421');
  });

  it('la estrella pide todas las etapas', () => {
    const drill = DRILLS[0];
    const passed = Object.fromEntries(drill.stages.map((s) => [stageKey(drill, s), 1]));
    expect(drillDone(drill, passed)).toBe(true);
    delete passed[stageKey(drill, 'derecha')];
    expect(drillDone(drill, passed)).toBe(false);
  });

  it('una vuelta acepta las notas antes de tiempo y anota dedo y fuerza', () => {
    const round = createRound(drillSong(drillById('mano')!, 'paralelo', 60));
    while (!round.done) {
      for (const { midi } of round.practice.pending()) expect(round.press(midi, 0, 70)).toBe('hit');
    }
    expect(round.hits).toHaveLength(18);
    expect(round.hits[0]).toEqual({ step: 0, hand: 'right', finger: 1, at: 0, velocity: 70 });
    expect(round.wrong).toEqual([]);
    round.practice.advance(100);
    expect(round.practice.finished).toBe(true);
  });
});

describe('lo que no cambia', () => {
  const song: Song = { id: 't', title: 't', measures: [0], notes: [{ midi: 60, start: 1, duration: 1, hand: 'right' }] };

  it('las canciones siguen sin aceptar lo muy adelantado', () => {
    const practice = new Practice(song);
    expect(practice.freeTempo).toBe(false);
    expect(practice.press(60)).toBe('early');
    expect(practice.time).toBeLessThan(0);
  });

  it('el dedo escrito manda sobre la sugerencia', () => {
    const notes = [{ ...song.notes[0], finger: 4 }];
    expect(fingering(notes).get(notes[0])).toBe(4);
  });

  it('guardar no borra lo que ya había', () => {
    const old = withTempo(passLesson(undefined, 'conocelo', 1), 'mano', { bpm: 68, streak: 0 });
    expect(passLesson(old, 'x', 2)).toEqual({ passed: { conocelo: 1, x: 2 }, tempo: { mano: { bpm: 68, streak: 0 } } });
  });
});
