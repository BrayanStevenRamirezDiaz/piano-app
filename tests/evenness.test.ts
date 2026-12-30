import { describe, expect, it, vi } from 'vitest';
import { createMetronome } from '../src/audio/metronome';
import { measure, type Hit } from '../src/school/evenness';
import { createRest, FASTEST, nextTempo, REST_AFTER, SLOWEST, START } from '../src/school/tempo';

/** 40 notas, una por paso, con los cinco dedos en orden. */
const hits = (at: (i: number) => number = (i) => i, velocity: (i: number) => number | null = () => 70): Hit[] =>
  Array.from({ length: 40 }, (_, i) => ({ step: i, hand: 'right', finger: (i % 5) + 1, at: at(i), velocity: velocity(i) }));

describe('parejo', () => {
  it('limpio y parejo al ritmo', () => {
    const out = measure(hits(), [], 40, 1);
    expect(out).toMatchObject({ good: true, fast: true, errors: 0, late: null, weak: null });
    expect(out.tip).toContain('Muy bien');
  });

  it('dice qué dedo llega tarde', () => {
    const out = measure(hits((i) => i + (i % 5 === 3 ? 0.6 : 0)), [], 40, 1);
    expect(out.evenTime).toBe(false);
    expect(out.late).toEqual({ hand: 'right', finger: 4 });
    expect(out.tip).toContain('dedo 4 de la derecha llega tarde');
  });

  it('dice qué dedo suena flojo', () => {
    const out = measure(hits(undefined, (i) => (i % 5 === 4 ? 35 : 80)), [], 40, 1);
    expect(out.evenForce).toBe(false);
    expect(out.weak).toEqual({ hand: 'right', finger: 5 });
    expect(out.tip).toContain('más flojo');
  });

  it('sin fuerza de verdad no la juzga', () => {
    const out = measure(hits(undefined, () => null), [], 40, 1);
    expect(out).toMatchObject({ force: null, evenForce: true, good: true });
  });

  it('con muchos errores no es limpia; la parada de un error no cuenta como desparejo', () => {
    expect(measure(hits(), [3, 9], 40, 1).clean).toBe(false);
    const out = measure(hits((i) => i + (i >= 10 ? 5 : 0)), [10], 40, 1);
    expect(out).toMatchObject({ clean: true, evenTime: true });
  });

  it('ir despacio no es ir al ritmo', () => {
    expect(measure(hits((i) => i * 2), [], 40, 1)).toMatchObject({ good: true, fast: false });
  });
});

describe('velocidad y descanso', () => {
  const good = { clean: true, good: true, fast: true };

  it('sube tras dos vueltas buenas y baja al fallar, con topes', () => {
    const one = nextTempo(START, good);
    expect(one).toEqual({ bpm: 60, streak: 1 });
    expect(nextTempo(one, good)).toEqual({ bpm: 68, streak: 0 });
    expect(nextTempo(one, { ...good, good: false })).toEqual({ bpm: 60, streak: 0 });
    expect(nextTempo(one, { ...good, clean: false })).toEqual({ bpm: 52, streak: 0 });
    expect(nextTempo({ bpm: SLOWEST, streak: 0 }, { ...good, clean: false }).bpm).toBe(SLOWEST);
    expect(nextTempo({ bpm: FASTEST, streak: 1 }, good).bpm).toBe(FASTEST);
  });

  it('propone descansar tras unos minutos, y parar un rato reinicia', () => {
    const rest = createRest();
    for (let t = 0; t <= REST_AFTER; t++) rest.note(t);
    expect(rest.due).toBe(true);
    rest.note(REST_AFTER + 61);
    expect(rest.due).toBe(false);
  });
});

describe('metrónomo', () => {
  it('programa un golpe por pulso hasta que se detiene', () => {
    vi.useFakeTimers();
    const starts: number[] = [];
    const context = {
      currentTime: 0,
      state: 'running',
      destination: {},
      createOscillator: () => ({ frequency: { value: 0 }, connect() {}, start: (at: number) => starts.push(at), stop() {} }),
      createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
    };
    const metronome = createMetronome(() => context as unknown as AudioContext);
    expect(metronome.running).toBe(false);
    metronome.start(60);
    for (let i = 1; i <= 30; i++) {
      context.currentTime = i / 10;
      vi.advanceTimersByTime(25);
    }
    expect(starts).toEqual([0, 1, 2, 3]);
    metronome.stop();
    context.currentTime = 10;
    vi.advanceTimersByTime(1000);
    expect(starts).toHaveLength(4);
    vi.useRealTimers();
  });
});
