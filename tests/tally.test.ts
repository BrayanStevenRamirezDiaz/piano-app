// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTally } from '../src/school/tally';
import type { School } from '../src/school/store';
import { dayKey, type Day } from '../src/songs/progress';
import type { Totals } from '../src/songs/level';

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => store.get(key),
  keys: async () => [...store.keys()],
  getMany: async (list: string[]) => list.map((key) => store.get(key)),
  update: async (key: string, change: (old: unknown) => unknown) => void store.set(key, change(store.get(key))),
}));
beforeEach(() => store.clear());

const day = () => store.get(`day:${dayKey(new Date())}`) as Day | undefined;

describe('lo que cuenta la Escuela', () => {
  it('suma tiempo y notas una sola vez, y solo mientras se toca', async () => {
    const tally = createTally('dedos');
    tally.tick(1, 0, true); // Sin haber pulsado nada.
    tally.press(100);
    tally.tick(2, 101, true);
    tally.tick(2, 102, false); // Fuera de una vuelta.
    tally.tick(2, 130, true); // Más de 10 segundos sin pulsar.
    for (const result of ['hit', 'hit', 'wrong', 'hit'] as const) tally.answer(result);
    await Promise.all([tally.save(), tally.save()]);
    await tally.save();
    expect(day()!.seconds).toBe(2);
    expect(store.get('totals') as Totals).toEqual({ notes: 3, streak: 2 });
    expect((store.get('school') as School).routine!.seconds).toEqual({ dedos: 2 });
  });

  it('guarda solo al juntar unos segundos', async () => {
    const tally = createTally('pedal');
    tally.press(0);
    for (let at = 1; at <= 6; at++) tally.tick(1, at, true);
    await vi.waitFor(() => expect(day()?.seconds).toBe(5));
  });

  it('al terminar dice solo las medallas nuevas', async () => {
    store.set('totals', { notes: 999, streak: 50 });
    const tally = createTally('memoria');
    // Como en la pantalla: al abrirla se lee lo que ya había, antes de tocar.
    await vi.waitFor(() => expect(store.get('medals')).toBeDefined());
    tally.answer('hit');
    const won = await tally.won();
    expect(won!.medals.map((m) => m.id)).toEqual(['notes-1000']);
    expect((await tally.won())!.medals).toEqual([]);
  });
});
