/** Las dos manos vistas desde arriba, con el número de cada dedo. */
import { svg } from './icons';
import { COLOR, HAND_COLOR } from './theme';

/** Punta de cada dedo de la mano derecha: del pulgar (1) al meñique (5). */
const TIPS = [[10, 44], [24, 14], [38, 8], [52, 14], [64, 26]];
const PALM = [36, 56];

function hand(offset: number, mirror: boolean, color: string) {
  const x = (value: number) => offset + (mirror ? 74 - value : value);
  return svg(
    'g',
    {},
    ...TIPS.map(([px, py]) =>
      svg('line', { x1: x(PALM[0]), y1: PALM[1], x2: x(px), y2: py, stroke: color, 'stroke-width': 11, 'stroke-linecap': 'round' }),
    ),
    svg('circle', { cx: x(PALM[0]), cy: PALM[1] + 2, r: 17, fill: color }),
    ...TIPS.flatMap(([px, py], i) => {
      const number = svg('text', { x: x(px), y: py + 3, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 700, fill: COLOR.lane });
      number.textContent = String(i + 1);
      return [svg('circle', { cx: x(px), cy: py, r: 5.5, fill: COLOR.white }), number];
    }),
  );
}

export const handArt = () =>
  svg(
    'svg',
    { viewBox: '0 0 170 78', class: 'hands', role: 'img', 'aria-label': 'Dedos de las dos manos: 1 es el pulgar y 5 el meñique' },
    hand(0, true, HAND_COLOR.left.color),
    hand(96, false, HAND_COLOR.right.color),
  );
