// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { School } from '../src/school/store';
import type { Totals } from '../src/songs/level';

const saved = new Map<string, unknown>();
vi.mock('idb-keyval', () => ({
  get: async (key: string) => saved.get(key),
  set: async (key: string, value: unknown) => void saved.set(key, value),
  update: async (key: string, change: (old: unknown) => unknown) => void saved.set(key, change(saved.get(key))),
  getMany: async (keys: string[]) => keys.map((key) => saved.get(key)),
  keys: async () => [...saved.keys()],
  del: async () => {},
}));
vi.mock('../src/audio/sound', () => ({
  echoes: () => true,
  sound: { unlock() {}, press() {}, release() {}, stopAll() {}, pedal() {}, play() {}, latency: () => 0 },
}));

/** Un lienzo de mentira: aquí no importa lo que se dibuja. */
const context: unknown = new Proxy(() => context, {
  // `measureText(...).width` tiene que dar un número.
  get: (_, key) => (key === 'width' ? 0 : key === Symbol.toPrimitive ? () => 0 : context),
  set: () => true,
});
const KEY: Record<string, string> = { Do: 'KeyA', Re: 'KeyS', Mi: 'KeyD', Fa: 'KeyF', Sol: 'KeyG', La: 'KeyH', Si: 'KeyJ' };
const type = (code: string) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code }));
};
const root = document.createElement('div');
const find = (text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent?.startsWith(text))!;
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const school = () => saved.get('school') as School;

beforeEach(() => {
  saved.clear();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
});
afterEach(() => vi.useRealTimers());

describe('rutina y unión con el resto', () => {
  it('la Escuela propone la rutina y "Empezar" abre el primer paso', async () => {
    const { showSchool } = await import('../src/ui/screens/school');
    const started: string[] = [];
    showSchool(root, () => {}, (route) => started.push(route));
    await wait(10);
    expect(root.textContent).toContain('Rutina de hoy');
    find('Empezar').click();
    expect(started).toEqual(['dedos-mano']);
  });

  it('una ronda de memoria cuenta sus notas una vez, el tiempo y avisa la medalla', async () => {
    saved.set('totals', { notes: 995, streak: 0 });
    const { showMemory } = await import('../src/ui/screens/memory');
    const leave = showMemory(root, 'blancas', () => {}, () => {});
    await wait(10);
    find('Empezar').click();
    for (let i = 0; i < 12; i++) {
      type(KEY[root.querySelector('.ask-note')!.textContent!]);
      await wait(1000);
    }
    await wait(10);
    expect(root.textContent).toContain('Medalla: 1000 notas');
    leave();
    await wait(60_000);
    expect(saved.get('totals') as Totals).toEqual({ notes: 1007, streak: 12 });
    const seconds = school().routine!.seconds.memoria!;
    expect(seconds).toBeGreaterThan(8);
    expect(seconds).toBeLessThan(14);
  });

  it('la barra salta al paso siguiente y deja salir', async () => {
    const { routineBar } = await import('../src/ui/routineSteps');
    const opened: string[] = [];
    const bar = routineBar('dedos-mano', (route) => opened.push(route), () => opened.push('salir'));
    root.replaceChildren(bar.element);
    await wait(10);
    expect(root.textContent).toContain('Rutina 1 de 3 · Calentar y dedos · 0:00 de 6 min');
    find('Saltar').click();
    await wait(10);
    expect(opened).toEqual(['memoria-negras']);
    expect(school().routine!.skipped).toEqual(['calentar']);
    find('Salir').click();
    expect(opened).toEqual(['memoria-negras', 'salir']);
    bar.leave();
  });

  it('el pedal de una canción se ve como guía y no cambia el puntaje', async () => {
    const { showPractice } = await import('../src/ui/screens/practice');
    const song = { id: 'p', title: 'p', measures: [0], notes: [{ midi: 60, start: 0, duration: 0.5, hand: 'right' as const }] };
    let leave = showPractice(root, song, () => {});
    expect(root.querySelector('.pedal-lane')).toBeNull();
    leave();
    leave = showPractice(root, { ...song, pedal: [{ from: 0, to: 0.5 }] }, () => {});
    expect(root.querySelector('.pedal-lane')).not.toBeNull();
    await wait(2000);
    type('KeyA');
    await wait(3000);
    expect(saved.get('best:p')).toBe(100);
    leave();
  });
});
