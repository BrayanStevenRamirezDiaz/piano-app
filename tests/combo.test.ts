import { describe, expect, it } from 'vitest';
import { Combo } from '../src/practice/combo';

describe('aciertos seguidos', () => {
  it('crece con cada acierto y vuelve a cero al fallar, recordando la mejor racha', () => {
    const combo = new Combo();
    for (const result of ['hit', 'hit', 'hit'] as const) combo.add(result);
    expect([combo.current, combo.best]).toEqual([3, 3]);
    combo.add('wrong');
    expect([combo.current, combo.best]).toEqual([0, 3]);
    combo.add('hit');
    expect([combo.current, combo.best]).toEqual([1, 3]);
  });

  it('no cambia con una pulsación adelantada o que no cuenta', () => {
    const combo = new Combo();
    combo.add('hit');
    combo.add('early');
    combo.add('ignored');
    expect([combo.current, combo.best]).toEqual([1, 1]);
  });

  it('empieza de cero en otra vuelta', () => {
    const combo = new Combo();
    combo.add('hit');
    combo.reset();
    expect([combo.current, combo.best]).toEqual([0, 0]);
  });
});
