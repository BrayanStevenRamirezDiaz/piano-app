import { DEMO } from '../../songs/demo';
import { listSongs } from '../../songs/library';
import type { Song } from '../../songs/model';
import { matches, searchLinks } from '../../songs/search';
import { h } from '../dom';
import { iconButton } from '../icons';

export interface SearchActions {
  open(song: Song): void;
  pickFile(): void;
  back(): void;
}

/** Lo último que se buscó, para no perderlo al volver de descargar el archivo. */
let lastQuery = '';

export function showSearch(root: HTMLElement, actions: SearchActions): () => void {
  const input = h('input', { id: 'query', type: 'search', value: lastQuery, placeholder: 'Sadness and Sorrow Naruto' });
  const found = h('ul', { className: 'songs' });
  const missing = h('p', { className: 'muted' });
  const links = h('p', { className: 'links' });
  let songs: Song[] = [DEMO];

  function update() {
    lastQuery = input.value;
    const query = input.value.trim();
    const hits = songs.filter((song) => matches(song.title, query));
    found.replaceChildren(
      ...hits.map((song) => {
        const button = h('button', { type: 'button', className: 'song', onclick: () => actions.open(song) }, song.title);
        button.dataset.song = song.id;
        return h('li', {}, button);
      }),
    );
    missing.textContent = !query
      ? 'Escribe el nombre de la canción.'
      : hits.length
        ? '¿No es ninguna de estas? Búscala en internet:'
        : 'No la tienes guardada. Búscala en internet:';
    links.replaceChildren(
      ...(query
        ? searchLinks(query).map(({ label, url }) =>
            h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: label }),
          )
        : []),
    );
  }

  input.oninput = update;
  root.replaceChildren(
    h(
      'main',
      { className: 'page' },
      h('h1', { textContent: 'Buscar por nombre' }),
      h('p', {}, h('label', { htmlFor: 'query', textContent: 'Canción ' }), input),
      found,
      missing,
      links,
      h('p', {
        className: 'muted',
        textContent:
          'Descarga el archivo .mid, .musicxml o .mxl y luego impórtalo aquí. Con la app instalada, también puedes compartirlo con Piano.',
      }),
      h(
        'div',
        { className: 'actions' },
        iconButton('import', 'Importar el archivo', actions.pickFile, 'Importar el archivo', 'primary'),
        iconButton('back', 'Volver', actions.back, 'Volver'),
      ),
    ),
  );
  update();
  void listSongs()
    .then((saved) => {
      songs = [DEMO, ...saved];
      update();
    })
    .catch(console.error);
  return () => {};
}
