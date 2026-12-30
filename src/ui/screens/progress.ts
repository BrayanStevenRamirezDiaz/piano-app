import { loadEntries, type Entry } from '../../songs/entries';
import { MEDALS, syncAwards, type Earned } from '../../songs/medals';
import type { Song } from '../../songs/model';
import { loadDays, mastery, readGoal, stars, streak, type Days } from '../../songs/progress';
import { lastWeek, totalStars } from '../../songs/week';
import { h } from '../dom';
import { icon, starRow } from '../icons';

export function showProgress(root: HTMLElement, open: (song: Song) => void) {
  const content = h('div');
  const error = h('p', { className: 'error', ariaLive: 'polite' });

  const figure = (value: string, label: string) =>
    h('p', { className: 'box figure' }, h('strong', { textContent: value }), h('small', { textContent: label }));

  function week(days: Days, goal: number) {
    const list = lastWeek(days, new Date(), goal);
    const top = Math.max(goal, ...list.map((d) => d.minutes));
    return h(
      'ol',
      { className: 'week box' },
      ...list.map((day) => {
        const bar = h('span', { className: day.met ? 'bar met' : 'bar' });
        bar.style.height = `${(day.minutes / top) * 100}%`;
        return h(
          'li',
          {
            className: day.today ? 'today-day' : '',
            ariaLabel: `${day.label}: ${day.minutes} minutos${day.met ? ', meta cumplida' : ''}`,
          },
          h('span', { textContent: String(day.minutes) }),
          h('span', { className: 'track' }, bar),
          h('span', { textContent: day.label }),
        );
      }),
    );
  }

  function medals(earned: Earned) {
    return h(
      'ul',
      { className: 'medals' },
      ...MEDALS.map(({ id, name, how }) => {
        const got = id in earned;
        return h(
          'li',
          { className: got ? 'medal got' : 'medal' },
          icon(got ? 'medal' : 'lock'),
          h('strong', { textContent: name }),
          h('span', { className: 'medal-state', textContent: got ? 'Ganada' : 'Bloqueada' }),
          h('small', { textContent: how }),
        );
      }),
    );
  }

  function songRow({ song, best, progress }: Entry) {
    const percent = mastery(song, progress?.clean ?? []);
    const fill = h('span');
    fill.style.width = `${percent}%`;
    const button = h(
      'button',
      { type: 'button', className: 'mastery', onclick: () => open(song) },
      h('span', { className: 'title', textContent: song.title }),
      h('span', { className: 'mastery-info' }, starRow(stars(best)), h('small', { textContent: `Dominio ${percent}%` })),
      h('span', { className: 'meter' }, fill),
    );
    button.dataset.song = song.id;
    return { percent, element: h('li', {}, button) };
  }

  async function refresh() {
    try {
      const [entries, days, awards] = await Promise.all([loadEntries(), loadDays(), syncAwards()]);
      const goal = readGoal();
      const count = streak(days, goal, new Date());
      const rows = entries.map(songRow).sort((a, b) => b.percent - a.percent);
      content.replaceChildren(
        h(
          'div',
          { className: 'figures' },
          figure(String(count), count === 1 ? 'día seguido' : 'días seguidos'),
          figure(`${totalStars(entries.map((e) => e.best))} de ${entries.length * 3}`, 'estrellas ganadas'),
        ),
        h('h2', { textContent: 'Últimos 7 días (minutos)' }),
        week(days, goal),
        h('h2', { textContent: `Medallas (${Object.keys(awards.medals).length} de ${MEDALS.length})` }),
        medals(awards.medals),
        h('h2', { textContent: 'Dominio por canción' }),
        h('ul', { className: 'songs' }, ...rows.map((row) => row.element)),
      );
    } catch (cause) {
      console.error(cause);
      error.textContent = 'No pude abrir lo guardado en este navegador.';
    } finally {
      page.classList.remove('loading');
    }
  }

  const page = h('main', { className: 'page loading' }, h('h1', { textContent: 'Progreso' }), content, error);
  root.replaceChildren(page);
  void refresh();

  return { refresh: () => void refresh(), leave: () => {} };
}
