import { registerSW } from 'virtual:pwa-register';
import './style.css';
import { sound } from './audio/sound';
import { autoConnect } from './midi/connection';
import { DEFAULT_CHOICE, type PracticeChoice } from './practice/options';
import type { Song } from './songs/model';
import type { SongFile } from './songs/parseMidi';
import { drillById } from './school/drills';
import { lessonById } from './school/lessons';
import { stepOfRoute } from './school/routine';
import { h } from './ui/dom';
import { isTab, navBar } from './ui/nav';
import { loadSong, songPicker, type Imported } from './ui/pickSong';
import { routineBar } from './ui/routineSteps';
import { showDrill } from './ui/screens/drill';
import { showHome } from './ui/screens/home';
import { showImport } from './ui/screens/import';
import { showLesson } from './ui/screens/lesson';
import { showLibrary } from './ui/screens/library';
import { GAMES, showMap, showMemory, type Game } from './ui/screens/memory';
import { enterFullscreen, showPractice } from './ui/screens/practice';
import { showProgress } from './ui/screens/progress';
import { showSchool } from './ui/screens/school';
import { showSearch } from './ui/screens/search';
import { showSettings } from './ui/screens/settings';
import { showSong } from './ui/screens/song';
import { Trail } from './ui/trail';

const root = document.getElementById('app')!;
let song: Song | null = null;
let choice: PracticeChoice = DEFAULT_CHOICE;
let imported: { file: SongFile; title: string } | null = null;

// La pantalla va en la dirección para que el botón "atrás" de Android funcione.
const trail = new Trail();
const go = (route: string) => (location.hash = route);
/** Va a una pantalla sin llenar el historial: retrocede si ya estaba detrás. */
function goTo(route: string) {
  const steps = trail.stepsTo(route);
  if (steps) history.go(steps);
  else if (steps === 0) location.replace(`#${route}`);
}
/** Desde Inicio se apila; entre secciones se reemplaza, así "atrás" lleva a Inicio. */
const goTab = (route: string) => (location.hash.slice(1) === '' ? go(route) : goTo(route));
const back = () => history.back();

/** La pantalla que está puesta (debajo de la carta, si está abierta). */
let base: { route: string; leave(): void; refresh?(): void } | null = null;
let closeCard: (() => void) | null = null;
/** La tarjeta que se tocó para abrir la carta: desde ahí crece y ahí vuelve el foco. */
let tapped: { element: HTMLElement; box: DOMRect } | null = null;
let stale = false;
/** Se está haciendo la rutina de hoy: las pantallas de práctica llevan su barra. */
let inRoutine = false;

function startRoutine(route: string) {
  inRoutine = true;
  go(route);
}

function openCard(chosen: Song) {
  song = chosen;
  const element = root.querySelector<HTMLElement>(`[data-song="${chosen.id}"]`);
  tapped = element && { element, box: element.getBoundingClientRect() };
  go('cancion');
}

/** Se llama desde un toque: hace falta para el sonido y la pantalla completa. */
function play(chosen: Song, next: PracticeChoice = DEFAULT_CHOICE) {
  song = chosen;
  choice = next;
  sound.unlock(); // Con este toque el audio queda listo y la primera tecla no llega tarde.
  if (matchMedia('(pointer: coarse)').matches) void enterFullscreen();
  go('practicar');
}

const importFile: Imported = (file, title) => {
  imported = { file, title };
  go('importar');
};

function showScreen(route: string): { leave(): void; refresh?(): void } {
  if (route === 'practicar') return { leave: showPractice(root, song!, back, () => goTo('canciones'), choice) };
  if (route === 'importar' && imported) {
    return { leave: showImport(root, imported.file, imported.title, () => goTo('canciones'), back) };
  }
  if (route === 'buscar') {
    const picker = songPicker(importFile, (message) => alert(message));
    return { leave: showSearch(root, { open: openCard, pickFile: () => picker.click(), back }) };
  }
  const step = practiceStep(route);
  if (step) return step;
  if (route === 'mapa') return { leave: showMap(root, back) };
  // Las cinco secciones, con el menú. Una dirección desconocida lleva a Inicio.
  const tab = isTab(route) ? route : '';
  const host = h('div');
  root.replaceChildren(host, navBar(tab, goTab));
  if (tab === 'canciones') return showLibrary(host, { open: openCard, importFile, search: () => go('buscar') });
  if (tab === 'escuela') return showSchool(host, go, startRoutine);
  if (tab === 'progreso') return showProgress(host, openCard);
  if (tab === 'ajustes') return showSettings(host);
  return showHome(host, { open: openCard, play });
}

/** Lección, dedos o memoria; durante la rutina, con su barra encima. */
function practiceStep(route: string): { leave(): void } | null {
  if (!stepOfRoute(route)) return null;
  const key = route.slice(route.indexOf('-') + 1);
  const lesson = route.startsWith('leccion-') && lessonById(key);
  const drill = route.startsWith('dedos-') && drillById(key);
  const game = route.startsWith('memoria-') && Object.hasOwn(GAMES, key) && (key as Game);
  if (!lesson && !drill && !game) return null;

  let host = root;
  let bar: ReturnType<typeof routineBar> | null = null;
  if (inRoutine) {
    bar = routineBar(route, goTo, () => goTo('escuela'));
    host = h('div');
    root.replaceChildren(h('div', { className: 'routine-screen' }, bar.element, host));
  }
  const leave = lesson
    ? showLesson(host, lesson, back, (id) => goTo(`leccion-${id}`))
    : drill
      ? showDrill(host, drill, back, (id) => goTo(`dedos-${id}`))
      : showMemory(host, game as Game, back, goTo);
  return {
    leave() {
      bar?.leave();
      leave();
    },
  };
}

function mount(route: string) {
  base?.leave();
  base = { route, ...showScreen(route) };
  window.scrollTo(0, 0);
}

function render() {
  let route = location.hash.slice(1);
  if ((route === 'cancion' || route === 'practicar') && !song) route = '';
  trail.visit(route);
  // Fuera de la práctica (y de su mapa) la rutina queda en pausa hasta tocar "Seguir".
  if (!stepOfRoute(route) && route !== 'mapa') inRoutine = false;
  const wasOpen = !!closeCard;
  closeCard?.();
  closeCard = null;

  if (route === 'cancion') {
    const behind = trail.previous ?? '';
    if (base?.route !== behind) mount(behind);
    closeCard = showSong(root, song!, { play, close: back, changed: () => (stale = true) }, tapped?.box);
    return;
  }
  // Al cerrar la carta, la pantalla de atrás sigue como estaba.
  if (wasOpen && base?.route === route) {
    if (stale) base.refresh?.();
    else if (tapped?.element.isConnected) tapped.element.focus({ preventScroll: true });
  } else mount(route);
  stale = false;
  tapped = null;
}

/** Archivo que llegó con "Compartir" de Android: lo dejó guardado share-target.js. */
async function openShared() {
  const cache = await caches.open('piano-compartido');
  const key = new URL('compartido', location.href).href.split('?')[0];
  const shared = await cache.match(key);
  if (!shared) return alert('No recibí el archivo. Prueba con "Importar" en Canciones.');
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
