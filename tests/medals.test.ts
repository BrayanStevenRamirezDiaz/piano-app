import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO } from '../src/songs/demo';
import { deleteSong } from '../src/songs/library';
import type { Days } from '../src/songs/progress';
import { grant, longestStreak, MEDALS, metMedals, newAwards, syncAwards, type MedalData } from '../src/songs/medals';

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

const NONE: MedalData = { bests: [], masteries: [], streakDays: 0, notes: 0, streak: 0 };
const run = (count: number, from = 1) =>
  Object.fromEntries(
    Array.from({ length: count }, (_, i) => [`2026-05-${String(from + i).padStart(2, '0')}`, { seconds: 600, goal: 10 }]),
  ) as Days;

describe('medallas cumplidas', () => {
  it('sin nada practicado no hay ninguna', () => {
    expect(metMedals(NONE)).toEqual([]);
    expect(MEDALS).toHaveLength(8);
  });

  it('cada una pide lo suyo, justo en el límite', () => {
    const met = (data: Partial<MedalData>) => metMedals({ ...NONE, ...data });
    expect(met({ bests: [undefined, 0] })).toEqual(['finished']);
    expect(met({ bests: [94] })).toEqual(['finished']);
    expect(met({ bests: [95] })).toEqual(['finished', 'three-stars']);
    expect(met({ streakDays: 6 })).toEqual([]);
    expect(met({ streakDays: 7 })).toEqual(['week']);
    expect(met({ streakDays: 30 })).toEqual(['week', 'month']);
    expect(met({ notes: 999 })).toEqual([]);
    expect(met({ notes: 1000 })).toEqual(['notes-1000']);
    expect(met({ notes: 10000 })).toEqual(['notes-1000', 'notes-10000']);
    expect(met({ streak: 49 })).toEqual([]);
    expect(met({ streak: 50 })).toEqual(['combo']);
    expect(met({ masteries: [99] })).toEqual([]);
    expect(met({ masteries: [0, 100] })).toEqual(['mastered']);
  });
});

describe('racha más larga', () => {
  const today = new Date(2026, 4, 30, 12);

  it('cuenta también una racha vieja que ya se rompió', () => {
    expect(longestStreak({ ...run(7, 1), ...run(2, 20) }, 10, today)).toBe(7);
    expect(longestStreak({}, 10, today)).toBe(0);
  });

  it('hoy se mide con la meta actual', () => {
    const days = { '2026-05-30': { seconds: 300, goal: 10 } };
    expect(longestStreak(days, 10, today)).toBe(0);
    expect(longestStreak(days, 5, today)).toBe(1);
  });
});

describe('ganar medallas', () => {
  it('lo ganado conserva su fecha y no se quita', () => {
    const first = grant(undefined, ['week'], 1);
    expect(grant(first, ['finished'], 2)).toEqual({ week: 1, finished: 2 });
    expect(grant({ week: 1 }, ['week'], 9)).toEqual({ week: 1 });
    expect(grant({ week: 1 }, [], 9)).toEqual({ week: 1 });
  });

  it('da las que ya se cumplen con lo guardado, y siguen al borrar la canción o romper la racha', async () => {
    store.set('best:demo', 100).set('progress:demo', { times: 1, clean: DEMO.measures.map((_, i) => i) });
    store.set('song:x', { ...DEMO, id: 'x' }).set('best:x', 50);
    for (const [key, day] of Object.entries(run(7))) store.set(`day:${key}`, day);
    const first = await syncAwards(10, new Date(2026, 4, 30));
    expect(Object.keys(first.medals).sort()).toEqual(['finished', 'mastered', 'three-stars', 'week']);
    expect(first.points).toBe(700);
    expect(first.level.level).toBe(4);

    await deleteSong('x');
    store.delete('best:demo');
    store.delete('progress:demo');
    const later = await syncAwards(10, new Date(2026, 5, 30));
    expect(later.medals).toEqual(first.medals);
    expect(later.level).toEqual(first.level);
  });

  it('las de notas salen de lo que se cuenta desde ahora', async () => {
    store.set('totals', { notes: 1000, streak: 50 });
    const awards = await syncAwards(10);
    expect(Object.keys(awards.medals).sort()).toEqual(['combo', 'notes-1000']);
  });

  it('dice qué es nuevo respecto a antes', () => {
    const before = { points: 90, level: { level: 1, done: 90, needed: 100 }, medals: { week: 1 } };
    const after = { points: 110, level: { level: 2, done: 10, needed: 200 }, medals: { week: 1, combo: 2 } };
    expect(newAwards(before, after)).toEqual({ level: 2, medals: [MEDALS.find((m) => m.id === 'combo')] });
    expect(newAwards(after, after)).toEqual({ level: undefined, medals: [] });
  });
});
