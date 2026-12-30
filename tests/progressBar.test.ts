// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { Song } from '../src/songs/model';
import { measureAtFraction, measureSpan, progressBar, worstMeasures } from '../src/ui/progressBar';

const SONG: Song = {
  id: 't',
  title: 't',
  notes: [{ midi: 60, start: 7, duration: 1, hand: 'right' }],
  measures: [0, 2, 4, 6],
};

describe('barra de avance', () => {
  it('convierte un punto de la barra en un compás', () => {
    expect(measureAtFraction(SONG, 0)).toBe(0);
    expect(measureAtFraction(SONG, 0.3)).toBe(1);
    expect(measureAtFraction(SONG, 1)).toBe(3);
    expect(measureAtFraction(SONG, -2)).toBe(0);
  });

  it('sabe qué parte de la barra ocupa cada compás', () => {
    expect(measureSpan(SONG, 1)).toEqual({ left: 0.25, width: 0.25 });
    expect(measureSpan(SONG, 3)).toEqual({ left: 0.75, width: 0.25 });
  });

  it('marca los compases con más errores, tres como mucho', () => {
    const errors = new Map([[0, 1], [1, 5], [2, 3], [3, 4]]);
    expect(worstMeasures(errors)).toEqual([1, 3, 2]);
    expect(worstMeasures(new Map())).toEqual([]);
  });

  it('se maneja con el teclado y dice el compás', () => {
    const seek = vi.fn();
    const bar = progressBar(SONG, seek);
    bar.update(2, 1, new Map());
    const element = bar.element;
    expect(element.getAttribute('role')).toBe('slider');
    expect(element.getAttribute('aria-label')).toBe('Avance de la canción');
    expect(element.getAttribute('aria-valuetext')).toBe('Compás 2 de 4');
    for (const key of ['ArrowRight', 'ArrowLeft', 'End', 'Home']) element.dispatchEvent(new KeyboardEvent('keydown', { key }));
    expect(seek.mock.calls.flat()).toEqual([2, 0, 3, 0]);
  });
});

describe('estrellas en la barra', () => {
  it('muestra las que se llevan y se esconde cuando no cuentan', () => {
    const bar = progressBar(SONG, () => {});
    const row = () => bar.element.querySelector<HTMLElement>('.progress-stars')!;
    expect(row().hidden).toBe(true);
    bar.update(2, 1, new Map(), 2);
    expect(row().hidden).toBe(false);
    expect(row().querySelectorAll('.on')).toHaveLength(2);
    bar.update(2, 1, new Map(), null);
    expect(row().hidden).toBe(true);
  });
});
