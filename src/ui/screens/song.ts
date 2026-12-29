/** La carta de una canción: se abre en grande sobre la pantalla donde se tocó. */
import { sound } from '../../audio/sound';
import { DEFAULT_CHOICE, HANDS, SPEEDS, type PracticeChoice } from '../../practice/options';
import { Preview } from '../../practice/preview';
import { DEMO } from '../../songs/demo';
import { loadEntry, type Entry } from '../../songs/entries';
import { deleteSong } from '../../songs/library';
import type { Song } from '../../songs/model';
import { removePhoto, savePhoto } from '../../songs/photo';
import { lastPlayedText, mastery, stars } from '../../songs/progress';
import { artMaker } from '../art';
import { h } from '../dom';
import { icon, iconButton, starRow } from '../icons';
import { hasTwoHands, songKind } from '../songText';

export interface SongActions {
  play(song: Song, choice: PracticeChoice): void;
  close(): void;
  /** Cambió la foto o se borró: la pantalla de atrás hay que volver a cargarla. */
  changed(): void;
}

/** Lo último que se eligió, mientras la app está abierta. */
let last: PracticeChoice = DEFAULT_CHOICE;
/** Milisegundos que tarda la carta en crecer. */
const GROW = 260;

/** `from` es el lugar de la tarjeta que se tocó: la carta crece desde ahí. */
export function showSong(root: HTMLElement, song: Song, actions: SongActions, from?: DOMRect): () => void {
  const choice: PracticeChoice = { ...last, hand: hasTwoHands(song) ? last.hand : 'both' };
  const arts = artMaker();
  const art = h('div', { className: 'card-art' });
  const info = h('div', { className: 'card-info' });
  const error = h('p', { className: 'error', ariaLive: 'polite' });
  let closed = false;
  let entry: Entry;

  // "Oír un trozo".
  let frame = 0;
  let listening = false;
  const listenButton = iconButton('listen', 'Oír un trozo', () => (listening ? stop() : void listen()), 'Oír un trozo');
  function showListen() {
    const text = listening ? 'Parar' : 'Oír un trozo';
    listenButton.ariaLabel = listenButton.title = text;
    listenButton.replaceChildren(icon(listening ? 'stop' : 'listen'), h('span', { textContent: text }));
  }
  function stop() {
    if (!listening) return;
    listening = false;
    cancelAnimationFrame(frame);
    sound.stopAll();
    showListen();
  }
  async function listen() {
    sound.unlock();
    listening = true;
    showListen();
    await sound.load();
    if (!listening) return;
    cancelAnimationFrame(frame);
    const preview = new Preview(song.notes, (midi, seconds, delay) => sound.play(midi, seconds, delay));
    let before = performance.now();
    const tick = (now: number) => {
      const seconds = Math.min(0.1, Math.max(0, (now - before) / 1000));
      before = now;
      if (preview.step(seconds, sound.latency())) frame = requestAnimationFrame(tick);
      else {
        // Las últimas notas se apagan solas.
        listening = false;
        showListen();
      }
    };
    frame = requestAnimationFrame(tick);
  }

  /** Botones de los que se elige uno. */
  function options<T>(label: string, list: [T, string][], value: T, choose: (value: T) => void) {
    const buttons: HTMLButtonElement[] = list.map(([id, text]) => {
      const button = h('button', { type: 'button', textContent: text, ariaPressed: String(id === value) });
      button.onclick = () => {
        buttons.forEach((b) => (b.ariaPressed = String(b === button)));
        choose(id);
      };
      return button;
    });
    return h('div', { className: 'chips', role: 'group', ariaLabel: label }, h('span', { className: 'muted', textContent: label }), ...buttons);
  }

  const picker = h('input', { type: 'file', accept: 'image/*', hidden: true });
  picker.onchange = async () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    error.textContent = '';
    try {
      await savePhoto(song.id, file);
      actions.changed();
      await refresh();
    } catch (cause) {
      console.error(cause);
      error.textContent = 'No pude usar esa imagen. Prueba con otra foto (JPG o PNG).';
    }
  };
  const photoButton = iconButton('image', 'Cambiar imagen', () => picker.click(), 'Cambiar imagen');
  const unphotoButton = iconButton('close', 'Quitar imagen', async () => {
    try {
      await removePhoto(song.id);
      actions.changed();
      await refresh();
      photoButton.focus();
    } catch (cause) {
      console.error(cause);
      error.textContent = 'No pude quitar la imagen.';
    }
  }, 'Quitar imagen');
  const deleteButton =
    song.id !== DEMO.id &&
    iconButton('trash', `Borrar ${song.title}`, async () => {
      if (!confirm(`¿Borrar "${song.title}" de la app?`)) return;
      stop();
      try {
        await deleteSong(song.id);
        actions.changed();
        actions.close();
      } catch (cause) {
        console.error(cause);
        error.textContent = 'No pude borrar la canción.';
      }
    }, 'Borrar', 'danger');

  function showEntry() {
    const { best, progress, photo } = entry;
    arts.clear();
    art.replaceChildren(arts.art(entry, 'wide'));
    unphotoButton.hidden = !photo;
    const stat = (name: string, value: string) => h('div', {}, h('dt', { textContent: name }), h('dd', { textContent: value }));
    const when = progress?.lastPlayed;
    info.replaceChildren(
      starRow(stars(best), 'big-stars'),
      h(
        'dl',
        { className: 'stats' },
        stat('Dominio', `${mastery(song, progress?.clean ?? [])}%`),
        stat('Mejor puntaje', best === undefined ? '—' : `${best}%`),
        stat('Veces tocada', String(progress?.times ?? 0)),
        stat('Última vez', when ? lastPlayedText(when, new Date()) : 'Nunca'),
      ),
    );
  }

  async function refresh() {
    try {
      entry = await loadEntry(song);
    } catch (cause) {
      console.error(cause);
      error.textContent = 'No pude abrir lo guardado de esta canción.';
      entry = { song, best: undefined, progress: undefined, photo: undefined };
    }
    if (!closed) showEntry();
  }

  const closeButton = iconButton('close', 'Cerrar', actions.close, '', 'close');
  const playButton = iconButton('play', `Tocar ${song.title}`, () => {
    stop();
    actions.play(song, choice);
  }, 'Tocar', 'primary play');
  const handOptions =
    hasTwoHands(song) &&
    options(
      'Mano',
      HANDS.map(([id, , text]): [PracticeChoice['hand'], string] => [id, text]),
      choice.hand,
      (hand) => {
        choice.hand = hand;
        last = { ...last, hand };
      },
    );
  const speedOptions = options(
    'Velocidad',
    SPEEDS.map((speed): [number, string] => [speed, `${speed * 100}%`]),
    choice.speed,
    (speed) => {
      choice.speed = speed;
      last = { ...last, speed };
    },
  );
  const card = h(
    'article',
    { className: 'card', role: 'dialog', ariaModal: 'true' },
    closeButton,
    art,
    h(
      'div',
      { className: 'card-body' },
      h('h2', { id: 'card-title', textContent: song.title }),
      h('p', { className: 'muted', textContent: songKind(song) }),
      info,
      handOptions,
      speedOptions,
      playButton,
      h('div', { className: 'actions' }, listenButton, photoButton, unphotoButton, deleteButton),
      error,
      picker,
    ),
  );
  card.setAttribute('aria-labelledby', 'card-title');
  // No se ve hasta tener los datos, para que nada salte al cargar.
  const sheet = h('div', { className: 'sheet loading' }, card);
  sheet.onclick = (event) => {
    if (event.target === sheet) actions.close();
  };
  // En el documento, porque el foco puede quedar fuera de la carta.
  const escape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') actions.close();
  };
  document.addEventListener('keydown', escape);

  // Lo de atrás no se puede tocar mientras la carta está abierta.
  const behind = [...root.children] as HTMLElement[];
  behind.forEach((element) => (element.inert = true));
  root.append(sheet);

  void refresh().then(() => {
    if (closed) return;
    sheet.classList.remove('loading');
    closeButton.focus();
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = card.getBoundingClientRect();
    const scale = `${from.width / to.width}, ${from.height / to.height}`;
    card.animate?.(
      [
        { transformOrigin: 'top left', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`, opacity: 0.4 },
        { transformOrigin: 'top left', transform: 'none', opacity: 1 },
      ],
      { duration: GROW, easing: 'ease-out' },
    );
  });

  const hush = () => {
    if (document.visibilityState === 'hidden') stop();
  };
  document.addEventListener('visibilitychange', hush);

  return () => {
    closed = true;
    stop();
    document.removeEventListener('visibilitychange', hush);
    document.removeEventListener('keydown', escape);
    arts.clear();
    sheet.remove();
    behind.forEach((element) => (element.inert = false));
  };
}
