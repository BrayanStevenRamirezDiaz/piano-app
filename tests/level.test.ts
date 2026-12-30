import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addPlayed, addTotals, levelInfo, loadTotals, pointsFor, totalPoints } from '../src/songs/level';

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => store.get(key),
  update: async (key: string, change: (old: unknown) => unknown) => void store.set(key, change(store.get(key))),
}));
beforeEach(() => store.clear());

describe('puntos', () => {
  it('son 10 por minuto practicado, de todos los días, más 1 por nota acertada', () => {
    const days = { '2026-05-09': { seconds: 90, goal: 10 }, '2026-05-10': { seconds: 33, goal: 10 } };
    expect(totalPoints(days, 0)).toBe(20); // 123 segundos
    expect(totalPoints(days, 7)).toBe(27);
    expect(totalPoints({}, 0)).toBe(0);
  });
});

describe('nivel', () => {
  it('cada nivel pide 100 puntos más que el anterior', () => {
    expect([1, 2, 3, 4, 10].map(pointsFor)).toEqual([0, 100, 300, 600, 4500]);
  });

  it('dice el nivel y cuánto va del siguiente', () => {
    expect(levelInfo(0)).toEqual({ level: 1, done: 0, needed: 100 });
    expect(levelInfo(99)).toEqual({ level: 1, done: 99, needed: 100 });
    expect(levelInfo(100)).toEqual({ level: 2, done: 0, needed: 200 });
    expect(levelInfo(350)).toEqual({ level: 3, done: 50, needed: 300 });
  });
});

describe('notas y mejor racha guardadas', () => {
  it('las notas se suman y la racha se queda con la mejor', () => {
    expect(addTotals(addTotals(undefined, 10, 8), 5, 3)).toEqual({ notes: 15, streak: 8 });
  });

  it('empiezan en cero y las llamadas a la vez no pierden sumas', async () => {
    expect(await loadTotals()).toEqual({ notes: 0, streak: 0 });
    await Promise.all([addPlayed(3, 3), addPlayed(4, 2)]);
    expect(await loadTotals()).toEqual({ notes: 7, streak: 3 });
  });
});
