// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

vi.mock('idb-keyval', () => ({ get: async () => undefined, update: async () => {} }));
vi.mock('../src/audio/sound', () => ({ echoes: () => true, sound: { unlock() {}, press() {}, release() {}, stopAll() {} } }));

describe('pantalla de dedos', () => {
  it('muestra las etapas, empieza una y la Escuela lleva a cada ejercicio', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { drillById } = await import('../src/school/drills');
    const { showDrill } = await import('../src/ui/screens/drill');
    const { showSchool } = await import('../src/ui/screens/school');
    const root = document.createElement('div');
    const find = (text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent?.startsWith(text))!;
    const leave = showDrill(root, drillById('mano')!, () => {}, () => {});
    expect(root.textContent).toContain('Si te duele, para.');
    find('Mano derecha').click();
    expect(find('Metrónomo').ariaPressed).toBe('false');
    leave();

    const opened: string[] = [];
    showSchool(root, (route) => opened.push(route));
    await vi.waitFor(() => expect(root.textContent).toContain('Arpegio de Sol'));
    // Ningún Hanon se ofrece hasta compararlo con el libro.
    expect(find('Hanon 1')).toBeUndefined();
    expect(root.textContent).toContain('cuando los compare con el libro');
    find('Escala de Do').click();
    expect(opened).toEqual(['dedos-escala-do']);
    expect(root.textContent).toContain('Pronto: Teclado de memoria.');
  });
});
