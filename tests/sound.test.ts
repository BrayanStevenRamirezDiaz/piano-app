import { describe, expect, it } from 'vitest';
import { createSound, echoes, VOICE_PEAK } from '../src/audio/sound';

/** Un audio de mentira que solo anota qué osciladores siguen sonando. */
function fake() {
  const oscillators: { stopAt: number }[] = [];
  let contexts = 0;
  /** El primer volumen que se crea es el general. */
  const gains: { value: number }[] = [];
  let compressors = 0;
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime(target: number) { this.value = target; }, cancelScheduledValues() {}, cancelAndHoldAtTime() {} });
  const node = () => ({ connect: (next: unknown) => next, disconnect() {} });
  const make = () => {
    contexts++;
    return {
      currentTime: 0,
      state: 'running',
      destination: node(),
      resume: async () => {},
      createGain() {
        const gain = param();
        gains.push(gain);
        return { ...node(), gain };
      },
      createDynamicsCompressor() {
        compressors++;
        return node();
      },
      createBiquadFilter: () => ({ ...node(), type: '', frequency: param(), Q: param() }),
      createPeriodicWave: () => ({}),
      createOscillator() {
        const oscillator = {
          ...node(),
          stopAt: Infinity,
          frequency: param(),
          setPeriodicWave() {},
          start() {},
          stop(at: number) {
            this.stopAt = at;
          },
        };
        oscillators.push(oscillator);
        return oscillator;
      },
    } as unknown as AudioContext;
  };
  return { make, oscillators, gains, contexts: () => contexts, compressors: () => compressors };
}

describe('sonido', () => {
  it('no abre el audio hasta que hace falta', () => {
    const audio = fake();
    const sound = createSound(audio.make);
    sound.stopAll();
    expect(audio.contexts()).toBe(0);
    sound.play(60, 1);
    sound.play(64, 1);
    expect(audio.contexts()).toBe(1);
  });

  it('ninguna nota queda pegada', () => {
    const audio = fake();
    const sound = createSound(audio.make);
    sound.press(60);
    expect(audio.oscillators[0].stopAt).toBeLessThan(10); // aunque nunca llegue el "soltar"
    sound.press(62);
    sound.release(62);
    sound.play(64, 30);
    expect(audio.oscillators[1].stopAt).toBeLessThan(1);
    sound.stopAll();
    for (const oscillator of audio.oscillators) expect(oscillator.stopAt).toBeLessThan(1);
  });

  it('con muchas notas a la vez la suma no puede saturar, y sin compresor', () => {
    const audio = fake();
    const sound = createSound(audio.make);
    sound.press(60);
    expect(audio.gains[0].value).toBe(1); // una nota sola suena a todo su volumen
    for (let midi = 61; midi < 72; midi++) sound.press(midi);
    expect(audio.gains[0].value * VOICE_PEAK * 12).toBeLessThanOrEqual(1);
    sound.stopAll();
    sound.press(60);
    expect(audio.gains[0].value).toBe(1);
    expect(audio.compressors()).toBe(0);
  });

  it('las teclas de la pantalla suenan solo sin piano', () => {
    expect(echoes({ kind: 'idle', text: '' })).toBe(true);
    expect(echoes({ kind: 'error', text: '' })).toBe(true);
    expect(echoes({ kind: 'empty', text: '' })).toBe(true);
    expect(echoes({ kind: 'connected', text: '' })).toBe(false);
    expect(echoes({ kind: 'warning', text: '' })).toBe(false);
  });
});
