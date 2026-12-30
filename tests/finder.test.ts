import { describe, expect, it } from 'vitest';
import {
  answer, grade, JUMPS, jumpQuestion, nextJump, passedRound, pick, QUESTIONS, record, speed, whiteFrom, type Stats,
} from '../src/school/finder';
import { noteName } from '../src/midi/notes';
import { withMemory } from '../src/school/store';

const q = (level: keyof typeof QUESTIONS, id: string) => QUESTIONS[level].find((x) => x.id === id)!;

describe('preguntas', () => {
  it('empieza por los grupos de 2 y 3 negras, sigue con las blancas y termina con las 61', () => {
    expect(QUESTIONS.negras.map((x) => x.id)).toEqual(['g2', 'g3']);
    expect(QUESTIONS.blancas).toHaveLength(7);
    expect(QUESTIONS.todas).toHaveLength(61);
    expect(q('todas', 'k36').midi).toBe(36);
  });

  it('en los primeros niveles vale cualquier octava; en todas, solo la pedida', () => {
    expect(answer(q('blancas', 'p0'), [], 84).result).toBe('bien');
    expect(answer(q('todas', 'k60'), [], 72).result).toBe('otra-zona');
    expect(answer(q('todas', 'k60'), [], 60).result).toBe('bien');
    expect(answer(q('todas', 'k60'), [], 62).result).toBe('no');
  });

  it('un grupo se completa con todas sus negras de una misma octava', () => {
    const two = q('negras', 'g2');
    const first = answer(two, [], 61);
    expect(first).toEqual({ result: 'sigue', pressed: [61] });
    expect(answer(two, first.pressed, 61).result).toBe('sigue');
    expect(answer(two, first.pressed, 75)).toEqual({ result: 'sigue', pressed: [75] });
    expect(answer(two, first.pressed, 63)).toEqual({ result: 'bien', pressed: [61, 63] });
    expect(answer(two, first.pressed, 66).result).toBe('no');
  });
});

describe('qué se repite', () => {
  it('guarda un promedio y sube o baja los fallos', () => {
    let s = record(undefined, 2000, false);
    expect(s).toEqual({ ms: 2000, miss: 0 });
    s = record(s, 4000, true);
    expect(s).toEqual({ ms: 2800, miss: 1 });
    expect(record(s, 2800, false).miss).toBe(0);
    expect(record(undefined, 60000, false).ms).toBe(10000);
  });

  it('pide más las lentas y falladas, y nunca dos veces seguidas la misma', () => {
    const list = QUESTIONS.blancas;
    const stats: Stats = Object.fromEntries(list.map((x) => [x.id, { ms: 1000, miss: 0 }]));
    stats.p5 = { ms: 8000, miss: 3 };
    const count: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) {
      const id = pick(list, stats, () => (i + 0.5) / 1000).id;
      count[id] = (count[id] ?? 0) + 1;
    }
    expect(count.p5).toBeGreaterThan(count.p0 * 5);
    for (let i = 0; i < 50; i++) expect(pick(list, stats, () => i / 50, 'p5').id).not.toBe('p5');
  });

  it('las que no se han visto salen antes que las rápidas', () => {
    const list = QUESTIONS.negras;
    const stats: Stats = { g2: { ms: 800, miss: 0 } };
    let fresh = 0;
    for (let i = 0; i < 100; i++) if (pick(list, stats, () => (i + 0.5) / 100).id === 'g3') fresh++;
    expect(fresh).toBeGreaterThan(70);
  });

  it('la ronda se supera con casi todas a la primera y a buen ritmo', () => {
    expect(passedRound('blancas', 10, 3000)).toBe(true);
    expect(passedRound('blancas', 9, 1000)).toBe(false);
    expect(passedRound('blancas', 12, 9000)).toBe(false);
  });
});

describe('saltos a ciegas', () => {
  it('cuenta en teclas blancas desde el Do central sin salir del teclado', () => {
    expect(whiteFrom(60, 4)).toBe(67);
    expect(whiteFrom(60, -2)).toBe(57);
    expect(whiteFrom(60, -Math.max(...JUMPS))).toBeGreaterThanOrEqual(36);
    expect(whiteFrom(60, Math.max(...JUMPS))).toBeLessThanOrEqual(96);
  });

  it('las distancias crecen con dos aciertos seguidos y bajan al fallar', () => {
    expect([...JUMPS]).toEqual([...JUMPS].sort((a, b) => a - b));
    let step = { index: 1, streak: 0 };
    step = nextJump(step, true);
    expect(step).toEqual({ index: 1, streak: 1 });
    expect(nextJump(step, true)).toEqual({ index: 2, streak: 0 });
    expect(nextJump(step, false)).toEqual({ index: 0, streak: 0 });
    expect(nextJump({ index: 0, streak: 1 }, false)).toEqual({ index: 0, streak: 0 });
  });

  it('pregunta a la distancia del nivel, a un lado o al otro', () => {
    const right = jumpQuestion(2, () => 0.9);
    const left = jumpQuestion(2, () => 0.1);
    expect(noteName(right.midi!)).toBe('Sol4');
    expect(noteName(left.midi!)).toBe('Fa3');
    expect(right.id).toBe('k67');
  });
});

describe('mapa', () => {
  it('clasifica cada tecla por lo que tarda', () => {
    expect(speed(undefined)).toBe('sin');
    expect(speed({ ms: 1500, miss: 0 })).toBe('rapida');
    expect(speed({ ms: 3000, miss: 0 })).toBe('regular');
    expect(speed({ ms: 6000, miss: 0 })).toBe('lenta');
    expect(speed({ ms: 1000, miss: 2 })).toBe('lenta');
    expect(grade({ k60: { ms: 1000, miss: 0 }, k62: { ms: 7000, miss: 0 } })).toEqual({
      rapida: [60], regular: [], lenta: [62], sin: 59,
    });
  });
});

describe('guardado', () => {
  it('suma lo de memoria sin tocar lo demás', () => {
    const old = { passed: { conocelo: 1 }, tempo: { mano: { bpm: 80, streak: 1 } }, memory: { stats: { k60: { ms: 1, miss: 0 } }, jump: 2 } };
    const next = withMemory(old, { k62: { ms: 2, miss: 0 } });
    expect(next.passed).toEqual(old.passed);
    expect(next.tempo).toEqual(old.tempo);
    expect(next.memory).toEqual({ stats: { k60: { ms: 1, miss: 0 }, k62: { ms: 2, miss: 0 } }, jump: 2 });
    expect(withMemory(undefined, {}, 3)).toEqual({ passed: {}, memory: { stats: {}, jump: 3 } });
  });
});
