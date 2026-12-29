import { registerSW } from 'virtual:pwa-register';
import './style.css';
import { sound } from './audio/sound';
import { autoConnect } from './midi/connection';
import type { Song } from './songs/model';
import type { SongFile } from './songs/parseMidi';
import { loadSong, songPicker, type Imported } from './ui/pickSong';
import { showImport } from './ui/screens/import';
import { showLibrary } from './ui/screens/library';
import { enterFullscreen, showPractice } from './ui/screens/practice';
import { showSearch } from './ui/screens/search';

const root = document.getElementById('app')!;
let song: Song | null = null;
let imported: { file: SongFile; title: string } | null = null;
let leave = () => {};

// La pantalla va en la dirección para que el botón "atrás" de Android funcione.
const go = (screen: string) => (location.hash = screen);
const home = () => go('');

const openSong = (chosen: Song) => {
  song = chosen;
  sound.unlock(); // Con este toque el audio queda listo y la primera tecla no llega tarde.
  if (matchMedia('(pointer: coarse)').matches) void enterFullscreen();
  go('practicar');
};
const importFile: Imported = (file, title) => {
  imported = { file, title };
  go('importar');
};

function render() {
  leave();
  if (location.hash === '#practicar' && song) leave = showPractice(root, song, home);
  else if (location.hash === '#importar' && imported) leave = showImport(root, imported.file, imported.title, home);
  else if (location.hash === '#buscar') {
    const picker = songPicker(importFile, (message) => alert(message));
    leave = showSearch(root, { open: openSong, pickFile: () => picker.click(), back: home });
  } else leave = showLibrary(root, { open: openSong, importFile, search: () => go('buscar') });
}

/** Archivo que llegó con "Compartir" de Android: lo dejó guardado share-target.js. */
async function openShared() {
  const cache = await caches.open('piano-compartido');
  const key = new URL('compartido', location.href).href.split('?')[0];
  const shared = await cache.match(key);
  if (!shared) return alert('No recibí el archivo. Prueba con "Importar canción".');
  await cache.delete(key);
  try {
    await loadSong(await shared.blob(), decodeURIComponent(shared.headers.get('x-nombre') ?? ''), importFile);
  } catch (cause) {
    console.error(cause);
    alert('No pude leer el archivo compartido. Sirven archivos .mid, .musicxml y .mxl.');
  }
}

window.addEventListener('hashchange', render);
const wasShared = new URLSearchParams(location.search).has('compartido');
if (location.hash || wasShared) history.replaceState(null, '', location.pathname);
render();
void sound.load(); // Las grabaciones del piano, para que la primera tecla ya suene.
if (wasShared) void openShared().catch(console.error);
void autoConnect();
registerSW({ immediate: true });
