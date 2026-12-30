/** La Escuela: cada camino es una constelación con una estrella por lección. */
import { drillDone, DRILLS, stageKey, type Drill, type Group } from '../../school/drills';
import { CHECKED } from '../../school/hanon';
import { LESSONS } from '../../school/lessons';
import { loadSchool, nextLessonId, type School } from '../../school/store';
import { spark } from '../constellation';
import { GAMES } from './memory';
import { h } from '../dom';
import { svg } from '../icons';
import { routineCard } from '../routineSteps';
import { COLOR } from '../theme';

/** Estrellas por fila, como mucho, y alto de cada fila en el dibujo. */
const ROW = 7;
const HEIGHT = 36;

interface Point {
  label: string;
  lit: boolean;
  next: boolean;
}

function path(items: Point[]) {
  const columns = Math.min(ROW, items.length);
  const rows = Math.ceil(items.length / columns);
  // En zigzag; cada fila vuelve en sentido contrario, para que la línea no cruce el dibujo.
  const points = items.map((_, i) => {
    const row = Math.floor(i / columns);
    const column = row % 2 ? columns - 1 - (i % columns) : i % columns;
    return { x: 8 + (column * 84) / (columns - 1), y: row * HEIGHT + (column % 2 ? 10 : 24) };
  });
  return svg(
    'svg',
    { viewBox: `0 0 100 ${rows * HEIGHT}`, class: 'path', 'aria-hidden': 'true' },
    ...points.slice(1).map((to, i) => {
      const both = items[i].lit && items[i + 1].lit;
      const from = points[i];
      return svg('line', { x1: from.x, y1: from.y, x2: to.x, y2: to.y, stroke: both ? COLOR.gold : COLOR.muted, 'stroke-width': 0.6, opacity: both ? 0.8 : 0.45 });
    }),
    ...points.flatMap(({ x, y }, i) => {
      const { label, lit, next } = items[i];
      const number = svg('text', { x, y: y + 11 });
      number.textContent = label;
      return [
        lit ? svg('path', { d: spark(x, y, 5.5), fill: COLOR.gold }) : svg('circle', { cx: x, cy: y, r: 2, fill: COLOR.muted }),
        // La que sigue lleva un anillo.
        ...(next ? [svg('circle', { cx: x, cy: y, r: 6, fill: 'none', stroke: COLOR.white, 'stroke-width': 0.8 })] : []),
        number,
      ];
    }),
  );
}

const GROUPS: [Group, string][] = [
  ['mano', 'Para empezar'],
  ['hanon', 'Hanon'],
  ['escala', 'Escalas'],
  ['arpegio', 'Arpegios'],
];
const OFFERED = DRILLS.filter((d) => d.group !== 'hanon' || CHECKED.includes(Number(d.label)));

const MEMORY = [
  ...Object.entries(GAMES).map(([id, { title, learn }]) => ({ id, title, learn, route: `memoria-${id}` })),
  // No es un juego aparte: se enciende dentro de un ejercicio o de una canción.
  { id: 'apagar', title: 'Teclas que se apagan', learn: 'Se encienden en un ejercicio o en «Repetir» de una canción', route: 'dedos-mano' },
];

/** `start`: abre un paso de la rutina, con su barra. */
export function showSchool(root: HTMLElement, open: (route: string) => void, start = open) {
  const today = h('div');
  const pedal = h('div');
  const hands = h('div');
  const memory = h('div');
  const error = h('p', { className: 'error', ariaLive: 'polite' });
  const page = h(
    'main',
    { className: 'page school loading' },
    h('h1', { textContent: 'Escuela' }),
    today,
    h('h2', { textContent: 'Pedal' }),
    pedal,
    h('h2', { textContent: 'Dedos' }),
    h('p', { className: 'muted', textContent: 'Si te duele, para.' }),
    hands,
    h('h2', { textContent: 'Teclado de memoria' }),
    h('p', { className: 'muted', textContent: 'Sin mirar tus manos.' }),
    memory,
    error,
  );
  root.replaceChildren(page);

  const item = (title: string, learn: string, state: string, next: boolean, route: string) =>
    h(
      'li',
      {},
      h(
        'button',
        { type: 'button', className: next ? 'next' : '', onclick: () => open(route) },
        h('span', {}, h('strong', { textContent: title }), !!learn && h('small', { textContent: learn })),
        h('span', { className: 'state', textContent: state }),
      ),
    );

  const drillState = (drill: Drill, passed: School['passed'], next: boolean) => {
    if (drillDone(drill, passed)) return 'Superado';
    const stages = drill.stages.filter((s) => stageKey(drill, s) in passed).length;
    return stages ? `${stages} de ${drill.stages.length}` : next ? 'Sigue' : '';
  };

  function show(school: School) {
    const { passed } = school;
    today.replaceChildren(routineCard(school, start));
    const next = nextLessonId(LESSONS.map((l) => l.id), passed);
    pedal.replaceChildren(
      path(LESSONS.map((l, i) => ({ label: String(i + 1), lit: l.id in passed, next: l.id === next }))),
      h(
        'ol',
        { className: 'lessons' },
        ...LESSONS.map((l, i) =>
          item(`${i + 1}. ${l.title}`, l.learn, l.id in passed ? 'Superada' : l.id === next ? 'Sigue' : '', l.id === next, `leccion-${l.id}`),
        ),
      ),
    );
    const stars = MEMORY.map((m) => ({ ...m, lit: `memoria-${m.id}` in passed }));
    const pending = stars.find((m) => !m.lit);
    memory.replaceChildren(
      path(stars.map((m, i) => ({ label: String(i + 1), lit: m.lit, next: m === pending }))),
      h(
        'ol',
        { className: 'lessons' },
        ...stars.map((m, i) =>
          item(`${i + 1}. ${m.title}`, m.learn, m.lit ? 'Superado' : m === pending ? 'Sigue' : '', m === pending, m.route),
        ),
      ),
      h('button', { type: 'button', className: 'map-button', textContent: 'Mapa de tu teclado', onclick: () => open('mapa') }),
    );
    const following = OFFERED.find((d) => !drillDone(d, passed));
    hands.replaceChildren(
      path(OFFERED.map((d) => ({ label: d.label, lit: drillDone(d, passed), next: d === following }))),
      ...GROUPS.flatMap(([group, title]) => [
        h('h3', { textContent: title }),
        group === 'hanon' && !CHECKED.length
          ? h('p', { className: 'muted', textContent: 'Pronto: los ejercicios de Hanon, cuando los compare con el libro.' })
          : h(
          'ul',
          { className: group === 'hanon' ? 'lessons compact' : 'lessons' },
          ...OFFERED.filter((d) => d.group === group).map((d) =>
            item(d.title, '', drillState(d, passed, d === following), d === following, `dedos-${d.id}`),
          ),
        ),
      ]),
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
