/** Lo que se ve al terminar una canción. */
import type { Practice } from '../../practice/engine';
import type { Medal } from '../../songs/medals';
import type { Song } from '../../songs/model';
import { isRecord, stars } from '../../songs/progress';
import { constellation, constellationSvg, newStars } from '../constellation';
import { button, h } from '../dom';
import { icon, starRow } from '../icons';

export interface Result {
  results: ReturnType<Practice['results']>;
  savesScore: boolean;
  jumped: boolean;
  /** El mejor puntaje guardado antes de esta vuelta. */
  best: number | undefined;
  /** Mejor racha de aciertos seguidos. */
  streak: number;
  /** Compases limpios antes y después. Sin `before` no se resalta ninguna estrella. */
  before: number[] | undefined;
  after: number[];
  /** Nivel y medallas ganados desde el resultado anterior. */
  awards?: { level: number | undefined; medals: Medal[] };
}

export interface ResultActions {
  again(): void;
  practiceWorst(measure: number): void;
  songs(): void;
}

export function resultScreen(song: Song, result: Result, on: ResultActions): HTMLElement {
  const { results, savesScore, jumped, best, streak, before, after, awards } = result;
  const award = (text: string) => h('li', {}, icon('medal'), h('span', { textContent: text }));
  const won = [
    ...(awards?.level ? [award(`Subiste al nivel ${awards.level}`)] : []),
    ...(awards?.medals.map((m) => award(`Medalla: ${m.name}`)) ?? []),
  ];
  const muted = (textContent: string) => h('p', { className: 'muted', textContent });
  const line = (label: string, value: string) =>
    h('p', {}, h('span', { textContent: label }), h('strong', { textContent: value }));
  const worst = results.hardest[0];
  const fresh = before ? newStars(constellation(song), before, after).filter(Boolean).length : 0;

  return h(
    'div',
    { className: 'result' },
    h(
      'div',
      { className: 'result-sky' },
      h('div', { className: 'art wide' }, constellationSvg(song, after, before)),
      fresh > 0 && muted(fresh === 1 ? '1 estrella nueva en la constelación' : `${fresh} estrellas nuevas en la constelación`),
    ),
    h(
      'div',
      { className: 'result-main' },
      h('h2', { textContent: 'Canción terminada' }),
      savesScore
        ? starRow(stars(results.percent), 'pop')
        : muted('Las estrellas se ganan con las dos manos, sin repetir ni saltar.'),
      h('p', { className: 'big', textContent: `${results.percent}%` }),
      savesScore && isRecord(results.percent, best) && h('p', { className: 'record', textContent: '¡Nuevo récord!' }),
      muted(`notas acertadas a la primera, ${results.errors} ${results.errors === 1 ? 'error' : 'errores'}`),
      jumped && muted('Saltaste compases: este puntaje no se guarda.'),
      won.length > 0 && h('ul', { className: 'awards' }, ...won),
    ),
    h(
      'div',
      { className: 'result-detail' },
      line('Mejor racha', `${streak} seguidos`),
      results.right !== null && line('Mano derecha', `${results.right}%`),
      results.left !== null && line('Mano izquierda', `${results.left}%`),
      worst !== undefined && line('Más difícil', results.hardest.map((m) => `compás ${m + 1}`).join(' y ')),
    ),
    h(
      'div',
      { className: 'result-actions' },
      button('Otra vez', on.again, worst === undefined ? 'primary' : ''),
      worst !== undefined && button('Practicar ese tramo', () => on.practiceWorst(worst), 'primary'),
      button('Canciones', on.songs),
    ),
  );
}
