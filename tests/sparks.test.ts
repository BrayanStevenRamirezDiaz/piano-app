import { describe, expect, it } from 'vitest';
import { LIFE, MAX_SPARKS, PER_HIT, Sparks } from '../src/ui/sparks';

describe('destellos', () => {
  it('cada acierto suelta unas pocas chispas', () => {
    const sparks = new Sparks();
    sparks.burst(60, '#fff');
    expect(sparks.count).toBe(PER_HIT);
  });

  it('nunca pasa del máximo, y se van las más viejas', () => {
    const sparks = new Sparks();
    for (let i = 0; i < 50; i++) sparks.burst(60, '#fff');
    sparks.burst(62, '#000');
    expect(sparks.count).toBe(MAX_SPARKS);
    expect(sparks.all.filter((s) => s.midi === 62)).toHaveLength(PER_HIT);
  });

  it('suben y se apagan solas', () => {
    const sparks = new Sparks();
    sparks.burst(60, '#fff', () => 0.5);
    sparks.advance(LIFE / 4);
    expect(sparks.all.every((s) => s.dy < 0)).toBe(true);
    sparks.advance(LIFE);
    expect(sparks.count).toBe(0);
  });

  it('se pueden quitar todas', () => {
    const sparks = new Sparks();
    sparks.burst(60, '#fff');
    sparks.clear();
    expect(sparks.count).toBe(0);
  });

  it('ignora una tecla que no está en el teclado', () => {
    const sparks = new Sparks();
    sparks.burst(10, '#fff');
    expect(sparks.count).toBe(0);
  });
});
