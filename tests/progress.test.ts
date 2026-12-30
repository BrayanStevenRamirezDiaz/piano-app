import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO } from '../src/songs/demo';
import type { Note, Song } from '../src/songs/model';
import {
  ActiveTime,
  addPracticeTime,
  addSeconds,
  dayKey,
  difficulty,
  isRecord,
  lastPlayedText,
  liveStars,
  loadDays,
  loadProgress,
  markPlayed,
  mastery,
  measureDone,
  played,
  saveMeasure,
  stars,
  streak,
  type Days,
} from '../src/songs/progress';
import { deleteSong } from '../src/songs/library';

/** IndexedDB de mentira: `update` cambia el valor de una vez, como la de verdad. */
const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => void store.set(key, value),
  del: async (key: string) => void store.delete(key),
  keys: async () => [...store.keys()],
  getMany: async (list: string[]) => list.map((key) => store.get(key)),
  update: async (key: string, change: (old: unknown) => unknown) => void store.set(key, change(store.get(key))),
}));
beforeEach(() => store.clear());

const day = (year: number, month: number, date: number, hour = 12) => new Date(year, month - 1, date, hour);
const met = (...keys: string[]): Days => Object.fromEntries(keys.map((k) => [k, { seconds: 600, goal: 10 }]));

describe('fechas y racha', () => {
  it('usa la fecha local, también cerca de la medianoche', () => {
    expect(dayKey(day(2026, 3, 5, 0))).toBe('2026-03-05');
    expect(dayKey(day(2026, 3, 5, 23))).toBe('2026-03-05');
  });

  it('cuenta los días seguidos que cumplieron la meta', () => {
    expect(streak(met('2026-05-08', '2026-05-09', '2026-05-10'), 10, day(2026, 5, 10))).toBe(3);
  });

  it('hoy sin cumplir no rompe la racha que llegó hasta ayer', () => {
    const days = { ...met('2026-05-08', '2026-05-09'), '2026-05-10': { seconds: 599, goal: 10 } };
    expect(streak(days, 10, day(2026, 5, 10))).toBe(2);
  });

  it('un día sin cumplir corta la racha', () => {
    expect(streak(met('2026-05-07', '2026-05-09'), 10, day(2026, 5, 10))).toBe(1);
    expect(streak(met('2026-05-08'), 10, day(2026, 5, 10))).toBe(0);
    expect(streak({}, 10, day(2026, 5, 10))).toBe(0);
  });

  it('sigue al cambiar de mes y de año', () => {
    expect(streak(met('2026-02-27', '2026-02-28', '2026-03-01'), 10, day(2026, 3, 1))).toBe(3);
    expect(streak(met('2026-12-31', '2027-01-01'), 10, day(2027, 1, 2, 0))).toBe(2);
  });

  it('cambiar la meta no cambia los días pasados; hoy usa la nueva', () => {
    const days: Days = { '2026-05-09': { seconds: 300, goal: 5 }, '2026-05-10': { seconds: 600, goal: 10 } };
    expect(streak(days, 30, day(2026, 5, 10))).toBe(1);
    expect(streak(days, 10, day(2026, 5, 10))).toBe(2);
  });

  it('dice cuándo se tocó por última vez', () => {
    const today = day(2027, 1, 2, 1);
    expect(lastPlayedText(day(2027, 1, 2, 0).getTime(), today)).toBe('hoy');
    expect(lastPlayedText(day(2027, 1, 1, 23).getTime(), today)).toBe('ayer');
    expect(lastPlayedText(day(2026, 12, 30).getTime(), today)).toBe('hace 3 días');
  });
});

describe('tiempo de práctica', () => {
  const run = (clock: ActiveTime, from: number, to: number, active = true) => {
    for (let t = from + 1; t <= to; t++) clock.tick(1, t, active);
  };

  it('no cuenta antes de la primera tecla', () => {
    const clock = new ActiveTime();
    run(clock, 0, 30);
    expect(clock.pending).toBe(0);
  });

  it('cuenta mientras se toca y se detiene al dejar de tocar', () => {
    const clock = new ActiveTime();
    clock.press(0);
    run(clock, 0, 60);
    expect(clock.pending).toBe(10);
    clock.press(60);
    run(clock, 60, 65);
    expect(clock.pending).toBe(15);
  });

  it('en pausa, escuchando o en el resumen no cuenta', () => {
    const clock = new ActiveTime();
    clock.press(0);
    run(clock, 0, 8, false);
    expect(clock.pending).toBe(0);
  });

  it('entrega cada segundo una sola vez y lo recupera si no se pudo guardar', () => {
    const clock = new ActiveTime();
    clock.press(0);
    run(clock, 0, 5);
    expect(clock.take()).toBe(5);
    expect(clock.take()).toBe(0);
    clock.giveBack(5);
    expect(clock.take()).toBe(5);
  });
});

describe('estrellas', () => {
  it('una por terminar, dos desde 80 y tres desde 95', () => {
    expect([undefined, 0, 79, 80, 94, 95, 100].map(stars)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
});

const note = (midi: number, start: number, hand: Note['hand'] = 'right'): Note => ({ midi, start, duration: 0.2, hand });
const song = (notes: Note[], measures = [0]): Song => ({ id: 't', title: 't', notes, measures });

describe('dominio', () => {
  const four = song([note(60, 0), note(60, 2), note(60, 4), note(20, 6)], [0, 2, 4, 6]);

  it('es la parte de los compases que salieron limpios la última vez', () => {
    expect(mastery(four, [])).toBe(0);
    expect(mastery(four, [0, 1])).toBe(67); // el compás sin notas del teclado no cuenta
    expect(mastery(four, [0, 1, 2, 3, 9])).toBe(100);
  });

  it('manda el último intento de cada compás', () => {
    let progress = measureDone(undefined, 1, true);
    progress = measureDone(progress, 1, true);
    progress = measureDone(progress, 0, true);
    expect(progress.clean).toEqual([0, 1]);
    expect(measureDone(progress, 1, false).clean).toEqual([0]);
  });
});

describe('dificultad', () => {
  const line = (count: number, gap: number, midi = (i: number) => 60 + (i % 3)) =>
    Array.from({ length: count }, (_, i) => note(midi(i), i * gap));

  it('el Himno a la alegría es fácil', () => {
    expect(difficulty(DEMO)).toBe('fácil');
  });

  it('una melodía lenta de una mano es fácil', () => {
    expect(difficulty(song(line(20, 0.6)))).toBe('fácil');
  });

  it('muy rápida ya es media', () => {
    expect(difficulty(song(line(96, 0.15)))).toBe('medio');
  });

  it('rápida, con acordes, saltos y dos manos es difícil', () => {
    const notes = line(40, 0.3, (i) => (i % 2 ? 84 : 60)).flatMap((n) => [n, note(n.midi + 4, n.start)]);
    expect(difficulty(song([...notes, ...line(10, 1.2, () => 40).map((n) => ({ ...n, hand: 'left' as const }))]))).toBe(
      'difícil',
    );
  });

  it('una canción vacía es fácil', () => {
    expect(difficulty(song([]))).toBe('fácil');
  });
});

describe('guardar el progreso', () => {
  it('cada vez que se toca suma una y cambia la fecha, sin tocar los compases', () => {
    const first = played(measureDone(undefined, 2, true), 1000);
    expect(played(first, 2000)).toEqual({ lastPlayed: 2000, times: 2, clean: [2] });
  });

  it('suma segundos al día y guarda la meta', () => {
    expect(addSeconds(addSeconds(undefined, 5, 10), 7, 20)).toEqual({ seconds: 12, goal: 20 });
  });

  it('las llamadas a la vez no pierden sumas', async () => {
    const now = day(2026, 5, 10);
    await Promise.all([addPracticeTime(5, now, 10), addPracticeTime(5, now, 10), markPlayed('t'), markPlayed('t'), saveMeasure('t', 0, true)]);
    expect((await loadDays())['2026-05-10'].seconds).toBe(10);
    expect(await loadProgress('t')).toMatchObject({ times: 2, clean: [0] });
  });

  it('borrar una canción borra su progreso y deja lo demás', async () => {
    store.set('song:t', {}).set('best:t', 90).set('best:otra', 50);
    await markPlayed('t');
    await addPracticeTime(5, day(2026, 5, 10), 10);
    await deleteSong('t');
    expect([...store.keys()].sort()).toEqual(['best:otra', 'day:2026-05-10']);
  });
});

describe('estrellas en curso', () => {
  const results = (percent: number) => ({ percent, right: percent, left: null });

  it('son las que se ganarían terminando con la precisión que se lleva', () => {
    expect([100, 95, 94, 80, 79, 0].map((p) => liveStars(results(p), true))).toEqual([3, 3, 2, 2, 1, 1]);
  });

  it('no salen antes del primer paso tocado', () => {
    expect(liveStars({ percent: 0, right: null, left: null }, true)).toBeNull();
  });

  it('no salen si el puntaje no se va a guardar', () => {
    expect(liveStars(results(100), false)).toBeNull();
  });
});

describe('nuevo récord', () => {
  it('hace falta superar un puntaje que ya estaba guardado', () => {
    expect(isRecord(90, 80)).toBe(true);
    expect(isRecord(80, 80)).toBe(false);
    expect(isRecord(70, 80)).toBe(false);
    expect(isRecord(100, undefined)).toBe(false);
  });
});
