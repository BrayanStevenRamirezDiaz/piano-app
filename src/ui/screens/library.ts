import { connect, getChannel, isOpen, onState, setChannel, type Channel } from '../../midi/connection';
import { DEMO } from '../../songs/demo';
import { bestScore, deleteSong, listSongs } from '../../songs/library';
import type { Song } from '../../songs/model';
import {
  difficulty,
  GOALS,
  lastPlayedText,
  loadDays,
  loadProgress,
  mastery,
  readGoal,
  saveGoal,
  stars,
  type Days,
  type SongProgress,
} from '../../songs/progress';
import { cover } from '../cover';
import { h } from '../dom';
import { iconButton, starRow } from '../icons';
import { songPicker, type Imported } from '../pickSong';
import { todayCard } from '../todayCard';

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

  const today = todayCard(GOALS, readGoal(), (goal) => {
    today.show(days, goal);
    void saveGoal(goal).catch(console.error);
  });
  let days: Days = {};
  const resume = h('div');

  interface Entry {
    song: Song;
    best: number | undefined;
    progress: SongProgress | undefined;
  }

  const entry = async (song: Song): Promise<Entry> => {
    const [best, progress] = await Promise.all([bestScore(song.id), loadProgress(song.id)]);
    return { song, best, progress };
  };

  function row({ song, best, progress }: Entry) {
    const hands = new Set(song.notes.map((n) => n.hand)).size > 1 ? 'Dos manos' : 'Una mano';
    const last = progress?.lastPlayed;
    const when = last ? `Tocada ${lastPlayedText(last, new Date())}` : best === undefined ? 'Nueva' : '';
    const open = h(
      'button',
      { type: 'button', className: 'song', onclick: () => actions.open(song) },
      h(
        'span',
        { className: 'song-name' },
        song.title,
        starRow(stars(best)),
        h('small', { textContent: `${difficulty(song).replace(/^./, (c) => c.toUpperCase())} · ${hands}` }),
        h('small', { textContent: [`Dominio ${mastery(song, progress?.clean ?? [])}%`, when].filter(Boolean).join(' · ') }),
      ),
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

  /** El botón para volver a la última canción que se tocó. */
  function showResume(entries: Entry[]) {
    const last = entries
      .filter((e) => e.progress?.lastPlayed)
      .sort((a, b) => b.progress!.lastPlayed! - a.progress!.lastPlayed!)[0];
    if (!last) return resume.replaceChildren();
    const open = iconButton('play', `Seguir practicando ${last.song.title}`, () => actions.open(last.song), '', 'primary resume');
    open.append(h('span', {}, 'Seguir practicando', h('small', { textContent: last.song.title })));
    resume.replaceChildren(open);
  }

  async function refresh() {
    try {
      const [songs, saved] = await Promise.all([listSongs(), loadDays()]);
      const entries = await Promise.all([DEMO, ...songs].map(entry));
      days = saved;
      today.show(days, readGoal());
      showResume(entries);
      list.replaceChildren(...entries.map(row));
    } catch (cause) {
      console.error(cause);
      error.textContent = 'No pude abrir las canciones guardadas en este navegador.';
      list.replaceChildren(row({ song: DEMO, best: undefined, progress: undefined }));
    } finally {
      page.classList.remove('loading');
    }
  }

  const page = h(
    'main',
    // No se ve hasta tener los datos, para que nada salte al cargar.
    { className: 'page loading' },
    h('h1', { textContent: 'Mis canciones' }),
    today.element,
    resume,
    list,
    h(
      'div',
      { className: 'actions' },
      iconButton('import', 'Importar canción', () => picker.click(), 'Importar canción', 'primary'),
      iconButton('search', 'Buscar por nombre', actions.search, 'Buscar por nombre'),
    ),
    picker,
    error,
    status,
    connectButton,
    h('p', { className: 'muted' }, h('label', { htmlFor: 'channel', textContent: 'Escuchar del piano: ' }), channel),
    h('p', {}, h('a', { className: 'foot-link', href: './prueba.html', textContent: 'Prueba de conexión' })),
    h(
      'p',
      { className: 'muted' },
      'Piano grabado: Salamander, de Alexander Holm (recortado), ',
      h('a', { href: 'https://creativecommons.org/licenses/by/3.0/deed.es', target: '_blank', rel: 'noopener', textContent: 'CC BY 3.0' }),
      '.',
    ),
  );
  root.replaceChildren(page);
  void refresh();

  return onState((state) => {
    status.textContent = state.text;
    status.className = `status ${state.kind}`;
    connectButton.hidden = isOpen(state);
  });
}
