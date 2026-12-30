import { describeError, listen, type NoteEvent } from './input';

export interface ConnectionState {
  kind: 'idle' | 'pending' | 'connected' | 'warning' | 'empty' | 'error';
  text: string;
}
export type Channel = '1' | 'all';

let state: ConnectionState = { kind: 'idle', text: 'Piano sin conectar' };
const stateListeners = new Set<(s: ConnectionState) => void>();
const noteListeners = new Set<(e: NoteEvent) => void>();

/** True cuando ya hay acceso MIDI y sobra el botón de conectar. */
export const isOpen = (s: ConnectionState) => s.kind === 'connected' || s.kind === 'warning' || s.kind === 'empty';

export const getChannel = (): Channel => (localStorage.getItem('piano.channel') === 'all' ? 'all' : '1');
export const setChannel = (channel: Channel) => localStorage.setItem('piano.channel', channel);

function setState(next: ConnectionState) {
  state = next;
  stateListeners.forEach((listener) => listener(state));
}

export function onState(listener: (s: ConnectionState) => void): () => void {
  stateListeners.add(listener);
  listener(state);
  return () => stateListeners.delete(listener);
}

export function onNote(listener: (e: NoteEvent) => void): () => void {
  noteListeners.add(listener);
  return () => noteListeners.delete(listener);
}

/** `down`: ya corregido si el pedal llega al revés; `raw`: tal como lo mandó el piano. */
type PedalListener = (down: boolean, raw: boolean) => void;
const pedalListeners = new Set<PedalListener>();
/** Último estado que mandó el piano; null si todavía no ha mandado ninguno. */
let pedalRaw: boolean | null = null;

export const getPedalInvert = () => localStorage.getItem('piano.pedalInvert') === 'on';
const tellPedal = (down: boolean, raw: boolean) => pedalListeners.forEach((listener) => listener(down, raw));

/** Algunos pedales llegan al revés: desde ahora se corrigen en toda la app. */
export function setPedalInvert(invert: boolean): void {
  if (invert === getPedalInvert()) return;
  localStorage.setItem('piano.pedalInvert', invert ? 'on' : 'off');
  if (pedalRaw !== null) tellPedal(pedalRaw !== invert, pedalRaw);
}

export function onPedal(listener: PedalListener): () => void {
  pedalListeners.add(listener);
  return () => pedalListeners.delete(listener);
}

/** Nombres de los pianos conectados, para rehacer el aviso al quitar una advertencia. */
let connected = '';

/** El piano manda las notas por otro canal: desde ahora se oyen todos. */
export function useAllChannels(): void {
  setChannel('all');
  if (state.kind === 'warning') setState({ kind: 'connected', text: `Piano conectado: ${connected}` });
}

export async function connect(): Promise<void> {
  if (state.kind === 'pending' || isOpen(state)) return;
  if (!window.isSecureContext || !navigator.requestMIDIAccess) {
    return setState({ kind: 'error', text: 'Este navegador no puede leer pianos. Usa Chrome.' });
  }
  setState({ kind: 'pending', text: 'Pidiendo permiso…' });
  try {
    let heardMainChannel = false;
    listen(await navigator.requestMIDIAccess(), {
      onDevices: (devices) => {
        connected = devices.map((d) => d.name).join(', ');
        // Sin piano, el pedal no puede quedarse pisado.
        if (!devices.length && pedalRaw !== null) {
          pedalRaw = null;
          tellPedal(false, false);
        }
        setState(
          devices.length
            ? { kind: 'connected', text: `Piano conectado: ${connected}` }
            : { kind: 'empty', text: 'No veo ningún piano: revisa el cable' },
        );
      },
      onNote: (event) => {
        // El acompañamiento del piano usa otros canales; por defecto se ignora.
        if (getChannel() === '1' && event.channel !== 1) {
          // Solo se avisa si por el canal 1 no ha llegado nada: entonces el piano usa otro.
          if (!heardMainChannel) {
            setState({ kind: 'warning', text: `Llegan notas por el canal ${event.channel}: elige “Todos los canales”` });
          }
          return;
        }
        heardMainChannel = true;
        if (state.kind === 'warning') setState({ kind: 'connected', text: 'Piano conectado' });
        noteListeners.forEach((listener) => listener(event));
      },
      onPedal: ({ down, channel }) => {
        if ((getChannel() === '1' && channel !== 1) || down === pedalRaw) return;
        pedalRaw = down;
        tellPedal(down !== getPedalInvert(), down);
      },
    });
  } catch (error) {
    setState({ kind: 'error', text: describeError(error) });
  }
}

/** Conecta sin preguntar si el permiso ya se había dado. */
export async function autoConnect(): Promise<void> {
  try {
    const permission = await navigator.permissions.query({ name: 'midi' as PermissionName });
    if (permission.state === 'granted') await connect();
  } catch {
    // Navegador sin consulta de permisos MIDI: queda el botón.
  }
}
