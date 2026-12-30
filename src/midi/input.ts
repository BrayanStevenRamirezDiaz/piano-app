export interface NoteEvent {
  type: 'on' | 'off';
  midi: number;
  velocity: number;
  /** Canal MIDI, de 1 a 16. */
  channel: number;
}

export interface PedalEvent {
  down: boolean;
  /** Canal MIDI, de 1 a 16. */
  channel: number;
}

export interface Device {
  id: string;
  name: string;
  manufacturer: string;
}

export interface MidiHandlers {
  onDevices(devices: Device[]): void;
  onNote(event: NoteEvent): void;
  onPedal?(event: PedalEvent): void;
  /** Todo mensaje de canal tal como llega, para diagnóstico. */
  onRaw?(data: Uint8Array): void;
}

/** Devuelve null si el mensaje no es de una nota. */
export function parseMidiMessage(data: ArrayLike<number>): NoteEvent | null {
  if (data.length < 3) return null;
  const kind = data[0] & 0xf0;
  if (kind !== 0x80 && kind !== 0x90) return null;
  // Un "note on" con velocidad 0 significa que la tecla se soltó.
  const type = kind === 0x90 && data[2] > 0 ? 'on' : 'off';
  return { type, midi: data[1], velocity: data[2], channel: (data[0] & 0x0f) + 1 };
}

/** El pedal de sostener es el control 64. Devuelve null si el mensaje es otra cosa. */
export function parsePedalMessage(data: ArrayLike<number>): PedalEvent | null {
  if (data.length < 3 || (data[0] & 0xf0) !== 0xb0 || data[1] !== 64) return null;
  return { down: data[2] >= 64, channel: (data[0] & 0x0f) + 1 };
}

/** Escucha todas las entradas, también las que se conecten después. */
export function listen(access: MIDIAccess, handlers: MidiHandlers): void {
  const receive = (message: MIDIMessageEvent) => {
    const data = message.data;
    // Desde 0xF0 son mensajes de sistema (reloj, "sigo aquí"), que llegan sin parar.
    if (!data || data[0] >= 0xf0) return;
    handlers.onRaw?.(data);
    const note = parseMidiMessage(data);
    if (note) handlers.onNote(note);
    const pedal = parsePedalMessage(data);
    if (pedal) handlers.onPedal?.(pedal);
  };

  const bind = () => {
    const devices: Device[] = [];
    access.inputs.forEach((input) => {
      if (input.state === 'disconnected') return;
      input.onmidimessage = receive;
      devices.push({
        id: input.id,
        name: input.name ?? 'Sin nombre',
        manufacturer: input.manufacturer ?? '',
      });
    });
    handlers.onDevices(devices);
  };

  access.onstatechange = bind;
  bind();
}

/** Explica en palabras sencillas por qué falló la conexión. */
export function describeError(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'SecurityError' || name === 'NotAllowedError') {
    return 'Chrome no tiene permiso para usar MIDI. Toca el candado junto a la dirección, permite MIDI y vuelve a intentarlo.';
  }
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return `No se pudo abrir MIDI (${detail}).`;
}
