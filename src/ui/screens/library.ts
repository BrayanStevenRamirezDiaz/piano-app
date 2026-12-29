import { connect, getChannel, isOpen, onState, setChannel, type Channel } from '../../midi/connection';
import { DEMO } from '../../songs/demo';
import { bestScore, deleteSong, listSongs } from '../../songs/library';
import type { Song } from '../../songs/model';
import { cover } from '../cover';
import { h } from '../dom';
import { iconButton } from '../icons';
import { songPicker, type Imported } from '../pickSong';

export interface LibraryActions {
  open(song: Song): void;
  importFile: Imported;
  search(): void;
}

export function showLibrary(root: HTMLElement, actions: LibraryActions): () => void {
  const status = h('p', { className: 'status' });
  const connectButton = iconButton('connect', 'Conectar piano', () => void connect(), 'Conectar piano');
  const list = h('ul', { className: 'songs' });
  const error = h('p', { className: 'error', ariaLive: 'polite' });

  const picker = songPicker(actions.importFile, (message) => (error.textContent = message));

  const channel = h(
    'select',
    { id: 'channel', onchange: () => setChannel(channel.value as Channel) },
    h('option', { value: '1', textContent: 'Solo canal 1' }),
    h('option', { value: 'all', textContent: 'Todos los canales' }),
  );
  channel.value = getChannel();

  async function row(song: Song) {
    const best = await bestScore(song.id);
    const hands = new Set(song.notes.map((n) => n.hand)).size > 1 ? 'Dos manos' : 'Una mano';
    const open = h(
      'button',
      { type: 'button', className: 'song', onclick: () => actions.open(song) },
      h('span', { className: 'song-name' }, song.title, h('small', { textContent: hands })),
      h('span', { className: 'song-score', textContent: best === undefined ? 'Nueva' : `${best}%` }),
    );
    open.prepend(cover(song));
    const remove =
      song.id !== DEMO.id &&
      iconButton('trash', `Borrar ${song.title}`, async () => {
        if (!confirm(`¿Borrar "${song.title}" de la app?`)) return;
        await deleteSong(song.id);
        await refresh();
      }, '', 'remove');
    return h('li', {}, open, remove);
  }

  async function refresh() {
    try {
      const songs = [DEMO, ...(await listSongs())];
      list.replaceChildren(...(await Promise.all(songs.map(row))));
    } catch (cause) {
      console.error(cause);
      error.textContent = 'No pude abrir las canciones guardadas en este navegador.';
    }
  }

  root.replaceChildren(
    h(
      'main',
      { className: 'page' },
      h('h1', { textContent: 'Mis canciones' }),
      status,
      connectButton,
      list,
      h(
        'div',
        { className: 'actions' },
        iconButton('import', 'Importar canción', () => picker.click(), 'Importar canción', 'primary'),
        iconButton('search', 'Buscar por nombre', actions.search, 'Buscar por nombre'),
      ),
      picker,
      error,
      h('p', { className: 'muted' }, h('label', { htmlFor: 'channel', textContent: 'Escuchar del piano: ' }), channel),
      h('p', {}, h('a', { className: 'foot-link', href: './prueba.html', textContent: 'Prueba de conexión' })),
    ),
  );
  void refresh();

  return onState((state) => {
    status.textContent = state.text;
    status.className = `status ${state.kind}`;
    connectButton.hidden = isOpen(state);
  });
}
