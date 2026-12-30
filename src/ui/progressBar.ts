/** Barra de avance: muestra dónde vas, dónde fallas más y deja saltar a un compás. */
import { measureAt, songEnd, type Song } from '../songs/model';
import { h } from './dom';
import { starRow } from './icons';

/** Compás que corresponde a un punto de la barra, de 0 (izquierda) a 1 (derecha). */
export const measureAtFraction = (song: Song, fraction: number) =>
  measureAt(song, Math.min(1, Math.max(0, fraction)) * songEnd(song));

/** Parte de la barra que ocupa un compás. */
export function measureSpan(song: Song, measure: number) {
  const end = songEnd(song) || 1;
  const left = Math.min(1, song.measures[measure] / end);
  const right = Math.min(1, (song.measures[measure + 1] ?? end) / end);
  return { left, width: Math.max(0, right - left) };
}

/** Los compases con más errores, del peor al menos malo. */
export const worstMeasures = (errors: Map<number, number>, count = 3) =>
  [...errors]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, count)
    .map(([measure]) => measure);

const percent = (fraction: number) => `${(fraction * 100).toFixed(1)}%`;

export function progressBar(song: Song, seek: (measure: number) => void) {
  const last = song.measures.length - 1;
  let measure = 0;
  let marked = '';
  const done = h('div', { className: 'progress-done' });
  const marks = h('div');
  const earned = h('div', { className: 'progress-stars', hidden: true });
  let shownStars: number | null = null;
  const element = h(
    'div',
    { className: 'progress', tabIndex: 0 },
    h('div', { className: 'progress-track' }, done, marks),
    earned,
  );
  element.setAttribute('role', 'slider');
  element.setAttribute('aria-label', 'Avance de la canción');
  element.setAttribute('aria-valuemin', '1');
  element.setAttribute('aria-valuemax', String(last + 1));

  element.onclick = (event) => {
    const box = element.firstElementChild!.getBoundingClientRect();
    seek(measureAtFraction(song, (event.clientX - box.left) / box.width));
  };
  element.onkeydown = (event) => {
    const to = {
      ArrowLeft: measure - 1,
      ArrowDown: measure - 1,
      ArrowRight: measure + 1,
      ArrowUp: measure + 1,
      PageDown: measure - 4,
      PageUp: measure + 4,
      Home: 0,
      End: last,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    seek(Math.min(last, Math.max(0, to)));
  };

  return {
    element,
    /** `time`: segundo por el que va la canción. Solo toca la página cuando algo cambia. */
    update(time: number, current: number, errors: Map<number, number>, stars: number | null = null) {
      if (stars !== shownStars) {
        shownStars = stars;
        earned.hidden = stars === null;
        earned.replaceChildren(...(stars === null ? [] : [starRow(stars)]));
      }
      const width = percent(Math.min(1, Math.max(0, time / (songEnd(song) || 1))));
      if (done.style.width !== width) done.style.width = width;
      measure = current;
      const text = `Compás ${current + 1} de ${last + 1}`;
      if (element.getAttribute('aria-valuetext') !== text) {
        element.setAttribute('aria-valuenow', String(current + 1));
        element.setAttribute('aria-valuetext', text);
      }
      const worst = worstMeasures(errors);
      if (worst.join() === marked) return;
      marked = worst.join();
      marks.replaceChildren(
        ...worst.map((m) => {
          const mark = h('div', { className: 'progress-mark' });
          const span = measureSpan(song, m);
          mark.style.left = percent(span.left);
          mark.style.width = percent(span.width);
          return mark;
        }),
      );
    },
  };
}
