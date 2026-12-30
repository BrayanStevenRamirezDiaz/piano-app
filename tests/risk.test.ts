// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { connect, getChannel, onNote, onState, useAllChannels, type ConnectionState } from '../src/midi/connection';
import { Practice } from '../src/practice/engine';
import { wouldLoseScore } from '../src/practice/risk';
import { DEMO } from '../src/songs/demo';

const played = (practice: Practice) => {
  practice.press(practice.pending()[0]?.midi ?? 37);
  practice.press(37);
  return practice;
};

describe('wouldLoseScore', () => {
  it('no pregunta si todavía no se tocó nada', () => {
    expect(wouldLoseScore(new Practice(DEMO, 'both', null))).toBe(false);
  });
  it('pregunta si hay una vuelta con puntaje empezada', () => {
    const practice = new Practice(DEMO, 'both', null);
    practice.advance(60);
    expect(wouldLoseScore(played(practice))).toBe(true);
  });
  it('no pregunta si esa vuelta no se iba a guardar', () => {
    const practice = new Practice(DEMO, 'right', null);
    practice.advance(60);
    expect(wouldLoseScore(played(practice))).toBe(false);
  });
});

describe('useAllChannels', () => {
  it('desde el aviso, empieza a oír el otro canal y quita el aviso', async () => {
    const input = { id: 'a', name: 'CASIO', manufacturer: '', state: 'connected', onmidimessage: null as null | ((m: unknown) => void) };
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      value: async () => ({ inputs: new Map([['a', input]]), onstatechange: null }),
      configurable: true,
    });
    let state!: ConnectionState;
    const notes: number[] = [];
    onState((next) => (state = next));
    onNote((event) => notes.push(event.midi));
    await connect();
    input.onmidimessage!({ data: new Uint8Array([0x92, 60, 90]) });
    expect(state.kind).toBe('warning');
    expect(notes).toEqual([]);

    useAllChannels();

    expect(getChannel()).toBe('all');
    expect(state).toEqual({ kind: 'connected', text: 'Piano conectado: CASIO' });
    input.onmidimessage!({ data: new Uint8Array([0x92, 62, 90]) });
    expect(notes).toEqual([62]);
  });
});
