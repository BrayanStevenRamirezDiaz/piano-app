import { registerSW } from 'virtual:pwa-register';
import './style.css';
import { autoConnect } from './midi/connection';
import type { Song } from './songs/model';
import type { MidiFile } from './songs/parseMidi';
import { showImport } from './ui/screens/import';
import { showLibrary } from './ui/screens/library';
import { enterFullscreen, showPractice } from './ui/screens/practice';

const root = document.getElementById('app')!;
let song: Song | null = null;
let imported: { file: MidiFile; title: string } | null = null;
let leave = () => {};

// La pantalla va en la dirección para que el botón "atrás" de Android funcione.
const go = (screen: string) => (location.hash = screen);
const home = () => go('');

function render() {
  leave();
  if (location.hash === '#practicar' && song) leave = showPractice(root, song, home);
  else if (location.hash === '#importar' && imported) leave = showImport(root, imported.file, imported.title, home);
  else {
    leave = showLibrary(root, {
      open: (chosen) => {
        song = chosen;
        if (matchMedia('(pointer: coarse)').matches) void enterFullscreen();
        go('practicar');
      },
      importFile: (file, title) => {
        imported = { file, title };
        go('importar');
      },
    });
  }
}

window.addEventListener('hashchange', render);
if (location.hash) history.replaceState(null, '', location.pathname);
render();
void autoConnect();
registerSW({ immediate: true });
