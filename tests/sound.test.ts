import { describe, expect, it } from 'vitest';
import { createSound, echoes, MASTER, MAX_VOICES, nearest, RECORDINGS, RELEASE } from '../src/audio/sound';

/** Un parámetro de audio que anota sus cambios y sabe cuánto vale en cada momento. */
function param(initial: number) {
  let events: { ramp: boolean; value: number; at: number }[] = [];
  const add = (ramp: boolean, value: number, at: number) => {
    events.push({ ramp, value, at });
    events.sort((a, b) => a.at - b.at);
  };
  return {
    value: initial,
    setValueAtTime: (value: number, at: number) => add(false, value, at),
    linearRampToValueAtTime: (value: number, at: number) => add(true, value, at),
    cancelScheduledValues(at: number) {
      events = events.filter((e) => e.at < at);
    },
    valueAt(time: number) {
      let value = this.value;
      let since = 0;
      for (const e of events) {
        if (e.at <= time) [value, since] = [e.value, e.at];
        else return e.ramp ? value + ((e.value - value) * (time - since)) / (e.at - since) : value;
      }
      return value;
    },
  };
}

interface FakeNode {
  to?: FakeNode;
  gain?: ReturnType<typeof param>;
}

/** Un audio de mentira: anota qué grabaciones suenan, cuándo y con qué volumen. */
function fake({ failing = new Set<string>() } = {}) {
  const sources: (FakeNode & { buffer: { name: string }; playbackRate: { value: number }; startAt: number; stopAt: number })[] = [];
  const gains: FakeNode[] = [];
  let contexts = 0;
  const node = <T extends object>(extra: T) => {
    const made = {
      ...extra,
      to: undefined as FakeNode | undefined,
      connect(next: FakeNode) {
        made.to = next;
        return next;
      },
      disconnect() {},
    };
    return made;
  };
  const context = {
    currentTime: 0,
    state: 'running',
    destination: {},
    resume: async () => {},
    decodeAudioData: async (bytes: { name: string }) => ({ name: bytes.name, duration: 6 }),
    createGain() {
      const gain = node({ gain: param(1) });
      gains.push(gain);
      return gain;
    },
    createBufferSource() {
      const source = node({
        buffer: null as unknown as { name: string },
        playbackRate: { value: 1 },
        startAt: -1,
        stopAt: Infinity,
        start(at: number) {
          source.startAt = at;
        },
        stop(at: number) {
          source.stopAt = at;
        },
      });
      sources.push(source);
      return source;
    },
  };
  const make = () => {
    contexts++;
    return context as unknown as AudioContext;
  };
  const asked: string[] = [];
  const loadRecording = async (name: string) => {
    asked.push(name);
    if (failing.has(name)) throw new Error('sin red');
    return { name } as unknown as ArrayBuffer;
  };
  /** Volumen de una nota en un momento: se multiplica por el camino hasta la salida. */
  const level = (index: number, time: number) => {
    let total = 1;
    for (let n = sources[index].to; n?.gain; n = n.to) total *= n.gain.valueAt(time);
    return total;
  };
  return { make, loadRecording, asked, context, sources, gains, level, failing, contexts: () => contexts };
}

async function ready(options?: Parameters<typeof fake>[0]) {
  const audio = fake(options);
  const sound = createSound(audio.make, audio.loadRecording);
  await sound.load();
  return { audio, sound };
}

/** Notas que siguen sonando a todo volumen en ese momento. */
const full = (audio: ReturnType<typeof fake>, time: number) =>
  audio.sources.filter((s, i) => s.startAt <= time && time < s.stopAt && audio.level(i, time) > 0.99 * MASTER);

describe('grabaciones', () => {
  it('son 21, de Do2 a Do7, cada tres semitonos', () => {
    expect(RECORDINGS).toHaveLength(21);
    expect(RECORDINGS.slice(0, 5)).toEqual(['C2', 'Ds2', 'Fs2', 'A2', 'C3']);
    expect(RECORDINGS.at(-1)).toBe('C7');
  });

  it('cada tecla usa la más cercana, afinada', () => {
    expect(nearest(60)).toEqual({ name: 'C4', rate: 1 });
    expect(nearest(61)).toEqual({ name: 'C4', rate: 2 ** (1 / 12) });
    expect(nearest(62)).toEqual({ name: 'Ds4', rate: 2 ** (-1 / 12) });
    expect(nearest(36).name).toBe('C2');
    expect(nearest(96).name).toBe('C7');
    expect(nearest(24)).toEqual({ name: 'C2', rate: 0.5 });
    expect(nearest(108)).toEqual({ name: 'C7', rate: 2 });
  });
});

describe('sonido', () => {
  it('no abre el audio hasta que se pide', () => {
    const audio = fake();
    createSound(audio.make, audio.loadRecording).stopAll();
    expect(audio.contexts()).toBe(0);
  });

  it('carga todo una sola vez y toca la grabación afinada', async () => {
    const { audio, sound } = await ready();
    await sound.load();
    expect(audio.asked).toHaveLength(21);
    expect(sound.loaded()).toBe(21);
    sound.press(61);
    expect(audio.sources[0].buffer.name).toBe('C4');
    expect(audio.sources[0].playbackRate.value).toBeCloseTo(2 ** (1 / 12));
    expect(audio.level(0, 0.003)).toBeCloseTo(MASTER); // el golpe suena casi desde el principio
    expect(audio.contexts()).toBe(1);
  });

  it('una grabación que falta no suena ni rompe nada, y se pide otra vez', async () => {
    const { audio, sound } = await ready({ failing: new Set(['C4']) });
    expect(sound.loaded()).toBe(20);
    expect(() => sound.press(60)).not.toThrow();
    sound.release(60);
    expect(audio.sources).toHaveLength(0);
    await sound.load(); // termina el intento que empezó al pulsar
    audio.failing.clear();
    await sound.load();
    sound.press(60);
    expect(audio.sources).toHaveLength(1);
  });

  it('tocar antes de que carguen no rompe nada', () => {
    const audio = fake();
    const sound = createSound(audio.make, audio.loadRecording);
    expect(() => sound.play(60, 1)).not.toThrow();
    expect(audio.sources).toHaveLength(0);
  });

  it('cada nota está en silencio hasta su entrada, para que no chasquee', async () => {
    const { audio, sound } = await ready();
    sound.play(60, 1, 2);
    expect(audio.level(0, 1.999)).toBe(0);
    expect(audio.level(0, 2.003)).toBeCloseTo(MASTER);
  });

  it('el volumen general no cambia, aunque suenen muchas notas', async () => {
    const { audio, sound } = await ready();
    sound.press(60);
    for (let midi = 61; midi < 72; midi++) sound.press(midi);
    sound.stopAll();
    sound.press(60);
    expect(audio.gains[0].gain!.value).toBe(MASTER);
    expect(audio.gains[0].gain!.valueAt(9)).toBe(MASTER);
  });

  it('al soltar la tecla se apaga en poco tiempo y sin saltos', async () => {
    const { audio, sound } = await ready();
    sound.press(60);
    audio.context.currentTime = 1;
    sound.release(60);
    expect(audio.level(0, 1)).toBeCloseTo(MASTER);
    expect(audio.level(0, 1 + RELEASE / 2)).toBeCloseTo(MASTER / 2);
    expect(audio.level(0, 1 + RELEASE)).toBeCloseTo(0);
    expect(audio.sources[0].stopAt).toBeCloseTo(1 + RELEASE);
  });

  it('repetir la misma tecla apaga la anterior suavemente', async () => {
    const { audio, sound } = await ready();
    sound.press(60);
    audio.context.currentTime = 1;
    sound.press(60);
    expect(audio.level(0, 1)).toBeCloseTo(MASTER);
    expect(audio.sources[0].stopAt).toBeCloseTo(1 + RELEASE);
    expect(audio.level(1, 1.003)).toBeCloseTo(MASTER);
  });

  it('ninguna nota queda pegada', async () => {
    const { audio, sound } = await ready();
    sound.press(60); // aunque nunca llegue el "soltar", se acaba la grabación
    expect(audio.sources[0].stopAt).toBeLessThanOrEqual(6);
    sound.play(64, 2, 0.5);
    expect(audio.sources[1].startAt).toBeCloseTo(0.5);
    expect(audio.level(1, 2.5)).toBeCloseTo(MASTER);
    expect(audio.sources[1].stopAt).toBeCloseTo(2.5 + RELEASE);
    sound.stopAll();
    for (const source of audio.sources) expect(source.stopAt).toBeLessThan(0.6);
  });

  it('parar también anula las notas programadas para después', async () => {
    const { audio, sound } = await ready();
    sound.play(60, 1, 0.3);
    audio.context.currentTime = 0.1;
    sound.stopAll();
    expect(audio.sources[0].stopAt).toBeLessThanOrEqual(audio.sources[0].startAt);
  });

  it('al pasar del máximo se apaga suavemente la más antigua', async () => {
    const { audio, sound } = await ready();
    for (let i = 0; i < MAX_VOICES + 6; i++) {
      audio.context.currentTime = i * 0.01;
      sound.press(36 + i);
    }
    const now = audio.context.currentTime;
    expect(full(audio, now + 0.2)).toHaveLength(MAX_VOICES);
    expect(audio.level(0, 1)).toBe(0);
    expect(audio.sources[0].stopAt).toBeGreaterThan(MAX_VOICES * 0.01); // no se corta de golpe
  });

  it('las notas programadas para momentos distintos no se roban entre sí', async () => {
    const { audio, sound } = await ready();
    for (let i = 0; i < 100; i++) sound.play(60, 0.2, i);
    for (let i = 0; i < 100; i++) expect(audio.level(i, i + 0.1)).toBeCloseTo(MASTER);
  });

  it('con el pedal pisado las notas soltadas siguen sonando', async () => {
    const { audio, sound } = await ready();
    sound.pedal(true);
    sound.press(60);
    sound.release(60);
    expect(audio.level(0, 1)).toBeCloseTo(MASTER);
    audio.context.currentTime = 1;
    sound.pedal(false);
    expect(audio.level(0, 1 + RELEASE)).toBeCloseTo(0);
  });

  it('subir el pedal no apaga la tecla que sigue pulsada', async () => {
    const { audio, sound } = await ready();
    sound.press(60);
    sound.pedal(true);
    sound.pedal(false);
    expect(audio.level(0, 1)).toBeCloseTo(MASTER);
  });

  it('parar todo apaga lo que sostenía el pedal y lo suelta', async () => {
    const { audio, sound } = await ready();
    sound.pedal(true);
    sound.press(60);
    sound.release(60);
    sound.stopAll();
    expect(audio.level(0, 1)).toBe(0);
    sound.press(62);
    sound.release(62);
    expect(audio.level(1, 1)).toBeCloseTo(0);
  });

  it('las teclas de la pantalla suenan solo sin piano', () => {
    expect(echoes({ kind: 'idle', text: '' })).toBe(true);
    expect(echoes({ kind: 'error', text: '' })).toBe(true);
    expect(echoes({ kind: 'empty', text: '' })).toBe(true);
    expect(echoes({ kind: 'connected', text: '' })).toBe(false);
    expect(echoes({ kind: 'warning', text: '' })).toBe(false);
  });
});
