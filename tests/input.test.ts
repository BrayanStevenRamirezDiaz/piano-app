import { describe, expect, it, vi } from 'vitest';
import { describeError, listen, parseMidiMessage, type Device } from '../src/midi/input';
import { noteName } from '../src/midi/notes';

describe('parseMidiMessage', () => {
  it('lee una tecla pulsada con su canal', () => {
    expect(parseMidiMessage([0x90, 60, 100])).toEqual({ type: 'on', midi: 60, velocity: 100, channel: 1 });
    expect(parseMidiMessage([0x92, 64, 1])?.channel).toBe(3);
  });

  it('trata note on con velocidad 0 como tecla soltada', () => {
    expect(parseMidiMessage([0x90, 60, 0])?.type).toBe('off');
    expect(parseMidiMessage([0x80, 60, 64])?.type).toBe('off');
  });

  it('ignora lo que no es una nota', () => {
    expect(parseMidiMessage([0xb0, 64, 127])).toBeNull();
    expect(parseMidiMessage([0xfe])).toBeNull();
  });
});

describe('noteName', () => {
  it('nombra el Do central y los extremos del teclado', () => {
    expect(noteName(60)).toBe('Do4');
    expect(noteName(36)).toBe('Do2');
    expect(noteName(96)).toBe('Do7');
    expect(noteName(70)).toBe('La#4');
  });
});

function fakeAccess() {
  const inputs = new Map<string, any>();
  return { inputs, onstatechange: null as null | (() => void) };
}
const fakeInput = (id: string) => ({ id, name: 'CASIO USB-MIDI', manufacturer: 'CASIO', state: 'connected', onmidimessage: null as any });

describe('listen', () => {
  it('detecta un piano conectado después, sus notas y su desconexión', () => {
    const access = fakeAccess();
    const onNote = vi.fn();
    let devices: Device[] = [];
    listen(access as unknown as MIDIAccess, { onNote, onDevices: (d) => (devices = d) });
    expect(devices).toEqual([]);

    const input = fakeInput('1');
    access.inputs.set('1', input);
    access.onstatechange!();
    expect(devices.map((d) => d.name)).toEqual(['CASIO USB-MIDI']);

    input.onmidimessage({ data: new Uint8Array([0xfe]) });
    input.onmidimessage({ data: new Uint8Array([0x90, 67, 90]) });
    expect(onNote).toHaveBeenCalledTimes(1);
    expect(onNote.mock.calls[0][0].midi).toBe(67);

    input.state = 'disconnected';
    access.onstatechange!();
    expect(devices).toEqual([]);
  });
});

describe('describeError', () => {
  it('explica un permiso denegado', () => {
    const error = Object.assign(new Error('denied'), { name: 'NotAllowedError' });
    expect(describeError(error)).toContain('permiso');
  });
});
