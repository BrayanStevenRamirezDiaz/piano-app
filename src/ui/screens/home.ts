import { DEMO } from '../../songs/demo';
import { lastPlayedEntry, loadEntries, type Entry } from '../../songs/entries';
import { syncAwards, type Awards } from '../../songs/medals';
import type { Song } from '../../songs/model';
import { lastPlayedText, loadDays, readGoal, stars } from '../../songs/progress';
import { artMaker } from '../art';
import { h } from '../dom';
import { iconButton, starRow } from '../icons';
import { levelCard } from '../levelCard';
import { pianoStatus } from '../pianoStatus';
import { songKind } from '../songText';
import { todayCard } from '../todayCard';

export interface HomeActions {
  open(song: Song): void;
  play(song: Song): void;
}

export function showHome(root: HTMLElement, actions: HomeActions) {
  const piano = pianoStatus('chip');
  const today = todayCard();
  const level = levelCard();
  const hero = h('section', { className: 'hero box' });
  const error = h('p', { className: 'error', ariaLive: 'polite' });
  const arts = artMaker();

  function showHero(entry: Entry, started: boolean) {
    const { song, best, progress } = entry;
    const last = progress?.lastPlayed;
    const card = h(
      'button',
      { type: 'button', className: 'hero-song', onclick: () => actions.open(song) },
      arts.art(entry, 'wide'),
      h('span', { className: 'title', textContent: song.title }),
      starRow(stars(best)),
      h('small', { textContent: [songKind(song), last && `Tocada ${lastPlayedText(last, new Date())}`].filter(Boolean).join(' · ') }),
    );
    card.dataset.song = song.id;
    const play = iconButton('play', `Tocar ${song.title}`, () => actions.play(song), 'Tocar', 'primary');
    hero.replaceChildren(h('h2', { textContent: started ? 'Sigue donde ibas' : 'Para empezar' }), card, play);
  }

  async function refresh() {
    try {
      // Si falla lo del nivel, el resto del inicio se ve igual.
      const awards = syncAwards().catch((cause): Awards | undefined => void console.error(cause));
      const [entries, days, won] = await Promise.all([loadEntries(), loadDays(), awards]);
      arts.clear();
      today.show(days, readGoal());
      level.show(won);
      const last = lastPlayedEntry(entries);
      showHero(last ?? entries[0], !!last);
    } catch (cause) {
      console.error(cause);
      error.textContent = 'No pude abrir las canciones guardadas en este navegador.';
      showHero({ song: DEMO, best: undefined, progress: undefined, photo: undefined }, false);
    } finally {
      page.classList.remove('loading');
    }
  }

  // No se ve hasta tener los datos, para que nada salte al cargar.
  const page = h('main', { className: 'page home loading' }, h('header', { className: 'home-head' }, h('h1', { textContent: 'Piano' }), piano.element), today.element, level.element, hero, error);
  root.replaceChildren(page);
  void refresh();

  return {
    refresh: () => void refresh(),
    leave() {
      piano.leave();
      arts.clear();
    },
  };
}
