import './test-page.css';
import { describeError, listen, type Device, type NoteEvent } from './midi/input';
import { FIRST_KEY, isBlackKey, LAST_KEY, noteName } from './midi/notes';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = byId('status');
const button = byId<HTMLButtonElement>('connect');
const noteLabel = byId('note');
const detail = byId('detail');
const count = byId('count');
const log = byId('log');

const keys = new Map<number, HTMLElement>();
for (let midi = FIRST_KEY; midi <= LAST_KEY; midi++) {
  const key = document.createElement('span');
  key.className = isBlackKey(midi) ? 'key black' : 'key';
  byId('keys').append(key);
  keys.set(midi, key);
}

const held = new Set<number>();
const tested = new Set<number>();
const messages: string[] = [];
let devices: Device[] = [];

function setStatus(text: string, kind: '' | 'ok' | 'error' = '') {
  status.textContent = text;
  status.className = `status ${kind}`;
}

function report(): string {
  return [
    `Navegador: ${navigator.userAgent}`,
    `Estado: ${status.textContent}`,
    `Entradas: ${devices.map((d) => `${d.name} (${d.manufacturer || 'sin fabricante'})`).join(', ') || 'ninguna'}`,
    'Últimos mensajes:',
    ...messages,
  ].join('\n');
}

function showDevices(found: Device[]) {
  devices = found;
  if (found.length) {
    setStatus(`Piano conectado: ${found.map((d) => d.name).join(', ')}`, 'ok');
  } else {
    setStatus('Permiso concedido, pero no veo ningún piano. Revisa el cable y que el piano esté encendido.');
    held.forEach((midi) => keys.get(midi)?.classList.remove('down'));
    held.clear();
  }
  log.textContent = report();
}

function showNote(event: NoteEvent) {
  const key = keys.get(event.midi);
  if (event.type === 'off') {
    held.delete(event.midi);
    key?.classList.remove('down');
    return;
  }
  held.add(event.midi);
  key?.classList.add('down', 'tested');
  if (key) tested.add(event.midi);
  noteLabel.textContent = [...held].sort((a, b) => a - b).map(noteName).join(' ');
  detail.textContent = `MIDI ${event.midi} · fuerza ${event.velocity} · canal ${event.channel}`;
  count.textContent = `Teclas probadas: ${tested.size} de ${keys.size}`;
}

function showRaw(data: Uint8Array) {
  messages.push([...data].map((byte) => byte.toString(16).padStart(2, '0')).join(' '));
  if (messages.length > 20) messages.shift();
  log.textContent = report();
}

async function connect() {
  if (!window.isSecureContext) return setStatus('Esta página necesita abrirse con HTTPS.', 'error');
  if (!navigator.requestMIDIAccess) return setStatus('Este navegador no puede leer pianos. Abre la página en Chrome.', 'error');
  button.disabled = true;
  setStatus('Pidiendo permiso…');
  try {
    listen(await navigator.requestMIDIAccess(), { onDevices: showDevices, onNote: showNote, onRaw: showRaw });
    button.hidden = true;
  } catch (error) {
    setStatus(describeError(error), 'error');
    button.disabled = false;
    log.textContent = report();
  }
}

button.addEventListener('click', connect);
byId<HTMLButtonElement>('copy').addEventListener('click', async (event) => {
  const target = event.currentTarget as HTMLButtonElement;
  try {
    await navigator.clipboard.writeText(report());
    target.textContent = 'Copiado';
  } catch {
    target.textContent = 'No se pudo copiar: selecciona el texto';
  }
});
log.textContent = report();
