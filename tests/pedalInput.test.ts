// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listenComputerKeyboard } from '../src/midi/simulated';

async function piano() {
  vi.resetModules();
  localStorage.clear();
  const input = { id: '1', name: 'CASIO', manufacturer: 'CASIO', state: 'connected', onmidimessage: null as any };
  const access = { inputs: new Map([['1', input]]), onstatechange: null as null | (() => void) };
  vi.stubGlobal('isSecureContext', true);
  Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async () => access });
  const connection = await import('../src/midi/connection');
  await connection.connect();
  const send = (...data: number[]) => input.onmidimessage({ data: new Uint8Array(data) });
  const unplug = () => {
    input.state = 'disconnected';
    access.onstatechange!();
  };
  return { connection, send, unplug };
}

afterEach(() => vi.unstubAllGlobals());

describe('pedal del piano', () => {
  it('avisa pisado y suelto, sin repetir', async () => {
    const { connection, send } = await piano();
    const seen: boolean[] = [];
    connection.onPedal((down) => seen.push(down));
    send(0xb0, 64, 127);
    send(0xb0, 64, 127);
    send(0xb0, 64, 0);
    send(0xb0, 64, 0);
    expect(seen).toEqual([true, false]);
  });

  it('usa el mismo filtro de canal que las notas y no estorba a las notas', async () => {
    const { connection, send } = await piano();
    const seen: boolean[] = [];
    const notes: number[] = [];
    connection.onPedal((down) => seen.push(down));
    connection.onNote((e) => notes.push(e.midi));
    send(0xb1, 64, 127);
    expect(seen).toEqual([]);
    send(0xb0, 64, 127);
    send(0x90, 60, 80);
    expect(notes).toEqual([60]);
    connection.setChannel('all');
    send(0xb1, 64, 0);
    expect(seen).toEqual([true, false]);
  });

  it('con el pedal al revés invierte, también el primer mensaje', async () => {
    const { connection, send } = await piano();
    connection.setPedalInvert(true);
    const seen: [boolean, boolean][] = [];
    connection.onPedal((down, raw) => seen.push([down, raw]));
    send(0xb0, 64, 0);
    send(0xb0, 64, 127);
    expect(seen).toEqual([[true, false], [false, true]]);
  });

  it('al desconectar el piano el pedal no queda pisado', async () => {
    const { connection, send, unplug } = await piano();
    const seen: boolean[] = [];
    connection.onPedal((down) => seen.push(down));
    send(0xb0, 64, 127);
    unplug();
    expect(seen).toEqual([true, false]);
  });
});

describe('barra espaciadora como pedal', () => {
  const key = (type: string, target: EventTarget = window) => {
    const event = new KeyboardEvent(type, { code: 'Space', bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  };

  it('pisa y suelta, y al salir no queda pisada', () => {
    const pedal = vi.fn();
    const stop = listenComputerKeyboard(() => {}, () => {}, pedal);
    expect(key('keydown').defaultPrevented).toBe(true);
    key('keyup');
    expect(pedal.mock.calls).toEqual([[true], [false]]);
    key('keydown');
    stop();
    expect(pedal.mock.calls.at(-1)).toEqual([false]);
  });

  it('no le quita el espacio a los botones ni a los campos', () => {
    const pedal = vi.fn();
    const stop = listenComputerKeyboard(() => {}, () => {}, pedal);
    for (const tag of ['button', 'input', 'select']) {
      const element = document.body.appendChild(document.createElement(tag));
      expect(key('keydown', element).defaultPrevented).toBe(false);
    }
    expect(pedal).not.toHaveBeenCalled();
    stop();
  });
});
