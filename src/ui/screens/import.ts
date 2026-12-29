import { noteName } from '../../midi/notes';
import { assignHands, defaultUses, MIDDLE_C, type TrackUse } from '../../songs/hands';
import { saveSong } from '../../songs/library';
import { bestOctaveShift } from '../../songs/model';
import { buildSong, type SongFile } from '../../songs/parseMidi';
import { button, h } from '../dom';

const USES: [TrackUse, string][] = [
  ['right', 'Mano derecha'],
  ['left', 'Mano izquierda'],
  ['split', 'Repartir entre las dos'],
  ['none', 'No usar'],
];

export function showImport(
  root: HTMLElement,
  file: SongFile,
  name: string,
  saved: () => void,
  cancel: () => void,
): () => void {
  const uses = [...(file.uses ?? defaultUses(file.tracks))];
  const title = h('input', { id: 'title', value: name });
  const error = h('p', { className: 'error', ariaLive: 'polite' });

  const split = h('select', { id: 'split', onchange: () => update() });
  for (let midi = 48; midi <= 72; midi++) split.append(h('option', { value: String(midi), textContent: noteName(midi) }));
  split.value = String(MIDDLE_C);
  const splitRow = h('p', { className: 'field' }, h('label', { htmlFor: 'split', textContent: 'La mano derecha empieza en ' }), split);

  const shiftBox = h('input', { type: 'checkbox', id: 'shift', checked: true });
  const shiftText = h('label', { htmlFor: 'shift' });
  const shiftRow = h('p', { className: 'field' }, shiftBox, shiftText);
  let shift = 0;

  function update() {
    splitRow.hidden = !uses.includes('split');
    const notes = file.tracks.flatMap((t, i) => assignHands(t.notes, uses[i], Number(split.value)));
    shift = bestOctaveShift(notes);
    shiftRow.hidden = shift === 0;
    const octaves = Math.abs(shift) === 1 ? '1 octava' : `${Math.abs(shift)} octavas`;
    shiftText.textContent = `Hay notas fuera de las 61 teclas. ${shift > 0 ? 'Subir' : 'Bajar'} la canción ${octaves}.`;
  }

  const tracks = file.tracks.map((track, i) => {
    const select = h('select', { id: `track-${i}` });
    select.append(...USES.map(([value, textContent]) => h('option', { value, textContent })));
    select.value = uses[i];
    select.onchange = () => {
      uses[i] = select.value as TrackUse;
      update();
    };
    const label = h('label', { htmlFor: select.id }, track.name, h('small', { textContent: `${track.notes.length} notas` }));
    return h('li', {}, label, select);
  });

  async function save() {
    if (uses.every((u) => u === 'none')) {
      error.textContent = 'Elige al menos una pista.';
      return;
    }
    const song = buildSong(file, {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      title: title.value.trim() || name,
      uses,
      splitAt: Number(split.value),
      octaveShift: shiftBox.checked ? shift : 0,
    });
    try {
      await saveSong(song);
      saved();
    } catch (cause) {
      console.error(cause);
      error.textContent = 'No pude guardar la canción en este navegador.';
    }
  }

  root.replaceChildren(
    h(
      'main',
      { className: 'page' },
      h('h1', { textContent: 'Importar canción' }),
      h('p', { className: 'field' }, h('label', { htmlFor: 'title', textContent: 'Nombre' }), title),
      h('ul', { className: 'tracks' }, ...tracks),
      splitRow,
      shiftRow,
      h('div', { className: 'actions' }, button('Guardar', () => void save(), 'primary'), button('Cancelar', cancel)),
      error,
    ),
  );
  update();
  return () => {};
}
