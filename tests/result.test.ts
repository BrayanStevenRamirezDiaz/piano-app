// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { DEMO } from '../src/songs/demo';
import { resultScreen, type Result } from '../src/ui/screens/result';

const RESULT: Result = {
  results: { percent: 96, right: 98, left: 90, errors: 2, hardest: [2, 4] },
  savesScore: true,
  jumped: false,
  best: 80,
  streak: 12,
  before: [],
  after: DEMO.measures.map((_, i) => i),
};
const actions = () => ({ again: vi.fn(), practiceWorst: vi.fn(), songs: vi.fn() });
const buttons = (screen: HTMLElement) => [...screen.querySelectorAll('button')];

describe('pantalla de resultado', () => {
  it('muestra estrellas, puntaje, récord, racha, manos y compás difícil', () => {
    const screen = resultScreen(DEMO, RESULT, actions());
    const text = screen.textContent!;
    for (const part of ['96%', '¡Nuevo récord!', '12', '98%', '90%', 'compás 3 y compás 5']) expect(text).toContain(part);
    expect(screen.querySelectorAll('.stars .on')).toHaveLength(3);
    expect(screen.querySelectorAll('.sky .fresh').length).toBeGreaterThan(0);
  });

  it('anuncia el nivel nuevo y las medallas nuevas, y nada si no hay', () => {
    const awards = { level: 3, medals: [{ id: 'combo' as const, name: '50 seguidos', how: '' }] };
    const screen = resultScreen(DEMO, { ...RESULT, awards }, actions());
    expect([...screen.querySelectorAll('.awards li')].map((li) => li.textContent)).toEqual([
      'Subiste al nivel 3',
      'Medalla: 50 seguidos',
    ]);
    for (const none of [undefined, { level: undefined, medals: [] }]) {
      expect(resultScreen(DEMO, { ...RESULT, awards: none }, actions()).querySelector('.awards')).toBeNull();
    }
  });

  it('tiene los tres botones y cada uno hace lo suyo', () => {
    const on = actions();
    const screen = resultScreen(DEMO, RESULT, on);
    expect(buttons(screen).map((b) => b.textContent)).toEqual(['Otra vez', 'Practicar ese tramo', 'Canciones']);
    for (const b of buttons(screen)) b.click();
    expect(on.again).toHaveBeenCalledOnce();
    expect(on.practiceWorst).toHaveBeenCalledWith(2);
    expect(on.songs).toHaveBeenCalledOnce();
  });

  it('sin puntaje guardado no hay estrellas ni récord, y sin errores no hay tramo', () => {
    const results = { ...RESULT.results, hardest: [] };
    const screen = resultScreen(DEMO, { ...RESULT, results, savesScore: false, jumped: true }, actions());
    expect(screen.textContent).not.toContain('¡Nuevo récord!');
    expect(screen.textContent).toContain('este puntaje no se guarda');
    expect(screen.querySelector('.stars')).toBeNull();
    expect(buttons(screen).map((b) => b.textContent)).toEqual(['Otra vez', 'Canciones']);
  });
});
