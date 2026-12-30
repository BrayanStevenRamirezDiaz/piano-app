// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { School } from '../src/school/store';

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
const context: unknown = new Proxy(() => context, { get: () => context, set: () => true });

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

describe('pantallas de memoria', () => {
  it('una ronda de blancas entera se supera, se guarda y sale en el mapa', async () => {
    const { showMemory, showMap } = await import('../src/ui/screens/memory');
    const leave = showMemory(root, 'blancas', () => {}, () => {});
    await wait(10);
    find('Empezar').click();
    for (let i = 0; i < 12; i++) {
      type(KEY[root.querySelector('.ask-note')!.textContent!]);
      await wait(1000);
    }
    expect(root.textContent).toContain('A la primera: 12 de 12');
    expect(school().passed['memoria-blancas']).toBeTruthy();
    expect(Object.keys(school().memory!.stats).some((id) => id.startsWith('k'))).toBe(true);
    leave();

    showMap(root, () => {});
    await wait(10);
    expect(root.textContent).toMatch(/Rápidas: [1-7]/);
    expect(root.querySelectorAll('.key-map rect')).toHaveLength(61);
  });

  it('un fallo enseña la respuesta y los saltos esperan el Do central', async () => {
    const { showMemory } = await import('../src/ui/screens/memory');
    const leave = showMemory(root, 'saltos', () => {}, () => {});
    await wait(10);
    find('Empezar').click();
    expect(root.querySelector('.ask-note')!.textContent).toBe('Do central');
    type('KeyA');
    expect(root.textContent).toContain('Salta 2 blancas');
    find('No sé').click();
    expect(root.textContent).toContain('Toca la tecla dorada');
    leave();
  });

  it('las ayudas se apagan al repetir un tramo, sin tocar puntajes ni compases dominados', async () => {
    const { showPractice } = await import('../src/ui/screens/practice');
    const song = { id: 't', title: 't', measures: [0], notes: [{ midi: 60, start: 0, duration: 0.5, hand: 'right' as const }] };
    const leave = showPractice(root, song, () => {});
    find('Repetir').click();
    find('Teclas que se apagan').click();
    const lap = async (mistake = false) => {
      await wait(2000);
      if (mistake) type('KeyS');
      type('KeyA');
      await wait(1000);
    };
    await lap();
    expect(root.textContent).toContain('Sin nombres.');
    const clean = JSON.stringify(saved.get('progress:t'));
    await lap(true);
    expect(root.textContent).toContain('Con todas las ayudas.');
    expect(JSON.stringify(saved.get('progress:t'))).toBe(clean);
    for (let i = 0; i < 4; i++) await lap();
    expect(root.textContent).toContain('De memoria.');
    expect(school().passed['memoria-apagar']).toBeTruthy();
    expect(saved.has('best:t')).toBe(false);
    leave();
  });
});
