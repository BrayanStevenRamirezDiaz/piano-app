/** La Escuela: cada camino es una constelación con una estrella por lección. */
import { LESSONS } from '../../school/lessons';
import { loadSchool, nextLessonId, type School } from '../../school/store';
import { spark } from '../constellation';
import { h } from '../dom';
import { svg } from '../icons';
import { COLOR } from '../theme';

/** Las estrellas van en zigzag de izquierda a derecha. */
const points = LESSONS.map((_, i) => ({ x: 8 + (i * 84) / (LESSONS.length - 1), y: i % 2 ? 10 : 24 }));

function path(passed: School['passed'], next: string | null) {
  const lit = LESSONS.map((lesson) => lesson.id in passed);
  return svg(
    'svg',
    { viewBox: '0 0 100 36', class: 'path', 'aria-hidden': 'true' },
    ...points.slice(1).map((to, i) => {
      const both = lit[i] && lit[i + 1];
      const from = points[i];
      return svg('line', { x1: from.x, y1: from.y, x2: to.x, y2: to.y, stroke: both ? COLOR.gold : COLOR.muted, 'stroke-width': 0.6, opacity: both ? 0.8 : 0.45 });
    }),
    ...points.flatMap(({ x, y }, i) => {
      const number = svg('text', { x, y: y + 11 });
      number.textContent = String(i + 1);
      return [
        lit[i] ? svg('path', { d: spark(x, y, 5.5), fill: COLOR.gold }) : svg('circle', { cx: x, cy: y, r: 2, fill: COLOR.muted }),
        // La que sigue lleva un anillo.
        ...(LESSONS[i].id === next ? [svg('circle', { cx: x, cy: y, r: 6, fill: 'none', stroke: COLOR.white, 'stroke-width': 0.8 })] : []),
        number,
      ];
    }),
  );
}

export function showSchool(root: HTMLElement, open: (id: string) => void) {
  const content = h('div');
  const error = h('p', { className: 'error', ariaLive: 'polite' });
  const page = h(
    'main',
    { className: 'page school loading' },
    h('h1', { textContent: 'Escuela' }),
    h('h2', { textContent: 'Pedal' }),
    content,
    h('p', { className: 'muted', textContent: 'Pronto: Dedos y Teclado de memoria.' }),
    error,
  );
  root.replaceChildren(page);

  function show({ passed }: School) {
    const next = nextLessonId(LESSONS.map((l) => l.id), passed);
    content.replaceChildren(
      path(passed, next),
      h(
        'ol',
        { className: 'lessons' },
        ...LESSONS.map((lesson, i) =>
          h(
            'li',
            {},
            h(
              'button',
              { type: 'button', className: lesson.id === next ? 'next' : '', onclick: () => open(lesson.id) },
              h('span', {}, h('strong', { textContent: `${i + 1}. ${lesson.title}` }), h('small', { textContent: lesson.learn })),
              h('span', { className: 'state', textContent: lesson.id in passed ? 'Superada' : lesson.id === next ? 'Sigue' : '' }),
            ),
          ),
        ),
      ),
    );
  }

  async function refresh() {
    try {
      show(await loadSchool());
    } catch (cause) {
      console.error(cause);
      error.textContent = 'No pude abrir lo guardado en este navegador.';
      show({ passed: {} });
    } finally {
      page.classList.remove('loading');
    }
  }
  void refresh();

  return { refresh: () => void refresh(), leave: () => {} };
}
