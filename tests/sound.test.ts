import { describe, expect, it } from 'vitest';
import { createSound, echoes } from '../src/audio/sound';

/** Un audio de mentira que solo anota qué osciladores siguen sonando. */
function fake() {
  const oscillators: { stopAt: number }[] = [];
  let contexts = 0;
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {}, cancelAndHoldAtTime() {} });
  const node = () => ({ connect: (next: unknown) => next, disconnect() {} });
  const make = () => {
    contexts++;
    return {
      currentTime: 0,
      state: 'running',
      destination: node(),
      resume: async () => {},
      createGain: () => ({ ...node(), gain: param() }),
      createDynamicsCompressor: node,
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
  return { make, oscillators, contexts: () => contexts };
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

  it('las teclas de la pantalla suenan solo sin piano', () => {
    expect(echoes({ kind: 'idle', text: '' })).toBe(true);
    expect(echoes({ kind: 'error', text: '' })).toBe(true);
    expect(echoes({ kind: 'empty', text: '' })).toBe(true);
    expect(echoes({ kind: 'connected', text: '' })).toBe(false);
    expect(echoes({ kind: 'warning', text: '' })).toBe(false);
  });
});
