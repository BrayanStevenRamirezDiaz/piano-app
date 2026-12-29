import { DEMO } from '../../songs/demo';
import { loadEntries, type Entry } from '../../songs/entries';
import { FILTERS, filterSongs, type Filter } from '../../songs/filters';
import type { Song } from '../../songs/model';
import { lastPlayedText, mastery, stars } from '../../songs/progress';
import { artMaker } from '../art';
import { h } from '../dom';
import { icon, iconButton, starRow } from '../icons';
import { songPicker, type Imported } from '../pickSong';
import { songKind } from '../songText';

export interface LibraryActions {
  open(song: Song): void;
  importFile: Imported;
  search(): void;
}

/** El filtro elegido se recuerda mientras la app está abierta. */
let filter: Filter = 'todas';

export function showLibrary(root: HTMLElement, actions: LibraryActions) {
  const list = h('ul', { className: 'songs' });
  const empty = h('p', { className: 'muted', textContent: 'No hay canciones en este filtro.', hidden: true });
  const error = h('p', { className: 'error', ariaLive: 'polite' });
  const picker = songPicker(actions.importFile, (message) => (error.textContent = message));
  const arts = artMaker();
  let entries: Entry[] = [];

  const chips = FILTERS.map(([id, text]) => {
    const chip = h('button', { type: 'button', textContent: text });
    chip.onclick = () => {
      filter = id;
      showList();
    };
    return chip;
  });

  function card(entry: Entry) {
    const { song, best, progress } = entry;
    const last = progress?.lastPlayed;
    const when = last ? `Tocada ${lastPlayedText(last, new Date())}` : best === undefined ? 'Nueva' : '';
    const open = h(
      'button',
      { type: 'button', className: 'song', onclick: () => actions.open(song) },
      arts.art(entry),
      h(
        'span',
        { className: 'song-name' },
        h('span', { className: 'title', textContent: song.title }),
        starRow(stars(best)),
        h('small', { textContent: songKind(song) }),
        h('small', { textContent: [`Dominio ${mastery(song, progress?.clean ?? [])}%`, when].filter(Boolean).join(' · ') }),
      ),
      icon('play'),
    );
    open.dataset.song = song.id;
    return h('li', {}, open);
  }

  function showList() {
    FILTERS.forEach(([id], i) => (chips[i].ariaPressed = String(id === filter)));
    const found = filterSongs(entries, filter);
    arts.clear();
    list.replaceChildren(...found.map(card));
    empty.hidden = found.length > 0;
  }

  async function refresh() {
    try {
      entries = await loadEntries();
    } catch (cause) {
      console.error(cause);
      error.textContent = 'No pude abrir las canciones guardadas en este navegador.';
      entries = [{ song: DEMO, best: undefined, progress: undefined, photo: undefined }];
    }
    showList();
    page.classList.remove('loading');
  }

  const page = h(
    'main',
    { className: 'page loading' },
    h('h1', { textContent: 'Canciones' }),
    h(
      'div',
      { className: 'actions' },
      iconButton('import', 'Importar canción', () => picker.click(), 'Importar', 'primary'),
      iconButton('search', 'Buscar por nombre', actions.search, 'Buscar'),
    ),
    error,
    h('div', { className: 'chips', role: 'group', ariaLabel: 'Filtrar canciones' }, ...chips),
    list,
    empty,
    picker,
  );
  root.replaceChildren(page);
  void refresh();

  return { refresh: () => void refresh(), leave: () => arts.clear() };
}
