import './test-page.css';
import { RECORDINGS, sound } from './audio/sound';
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
    ...audioReport(),
    'Últimos mensajes:',
    ...messages,
  ].join('\n');
}

/** Datos que solo algunos navegadores dan: no están en los tipos de TypeScript. */
type ExtraAudio = AudioContext & {
  playbackStats?: Record<string, unknown>;
  renderCapacity?: EventTarget & { start(options: { updateInterval: number }): void };
};
const STATS = ['underrunDuration', 'underrunEvents', 'totalDuration', 'averageLatency', 'minimumLatency', 'maximumLatency'];
const LOAD = ['averageLoad', 'peakLoad', 'underrunRatio'];
let capacity = 'no disponible';
let watching = false;

const fields = (source: object, names: string[]) =>
  names.map((name) => `${name}=${(source as Record<string, unknown>)[name] ?? '?'}`).join(', ');

function audioReport(): string[] {
  const audio = sound.context() as ExtraAudio | null;
  if (!audio) return ['Audio: sin probar (toca "Probar sonido")'];
  return [
    `Audio: ${audio.state}, ${audio.sampleRate} Hz`,
    `baseLatency: ${audio.baseLatency ?? 'no disponible'}`,
    `outputLatency: ${audio.outputLatency ?? 'no disponible'}`,
    `Grabaciones cargadas: ${sound.loaded()} de ${RECORDINGS.length}`,
    `playbackStats: ${audio.playbackStats ? fields(audio.playbackStats, STATS) : 'no disponible'}`,
    `renderCapacity: ${capacity}`,
  ];
}

/** Si el navegador mide cuánto le cuesta generar el audio, se anota cada segundo. */
function watchCapacity() {
  const meter = (sound.context() as ExtraAudio | null)?.renderCapacity;
  if (!meter || watching) return;
  watching = true;
  capacity = 'midiendo';
  meter.addEventListener('update', (event) => (capacity = fields(event, LOAD)));
  meter.start({ updateInterval: 1 });
}

async function testSound() {
  sound.unlock(); // Dentro del toque, para que Chrome deje sonar.
  const note = byId('sound-status');
  note.textContent = 'Cargando el piano…';
  await sound.load();
  watchCapacity();
  const loaded = sound.loaded();
  note.textContent =
    loaded === RECORDINGS.length
      ? 'Sonando: una nota, un acorde y una escala.'
      : `Solo cargaron ${loaded} de ${RECORDINGS.length} grabaciones. Revisa el internet y prueba otra vez.`;
  sound.stopAll();
  sound.play(60, 1);
  for (const midi of [48, 55, 60, 64, 67, 72]) sound.play(midi, 1.5, 1.3);
  [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24].forEach((step, i) => sound.play(60 + step, 0.12, 3.1 + i * 0.1));
  // Al terminar, el diagnóstico ya tiene los datos de lo que sonó.
  setTimeout(() => (log.textContent = report()), 5000);
  log.textContent = report();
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
byId('sound').addEventListener('click', () => void testSound());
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
