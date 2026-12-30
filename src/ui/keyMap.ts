/** Las 61 teclas en pequeño: para marcar una zona o para ver cuánto cuesta cada una. */
import { FIRST_KEY, LAST_KEY } from '../midi/notes';
import type { Speed } from '../school/finder';
import { svg } from './icons';
import { keyBox, WHITE_KEYS } from './layout';
import { COLOR, HAND_COLOR } from './theme';

/** Cada tecla blanca mide 10 de ancho. */
const W = 10;
const H = 48;

/** El color y, para no depender de él, un signo distinto. */
export const SPEED_STYLE: Record<Speed, { label: string; fill: string }> = {
  rapida: { label: 'Punto: rápida (menos de 2 segundos)', fill: HAND_COLOR.left.color },
  regular: { label: 'Raya: regular (de 2 a 4 segundos)', fill: COLOR.gold },
  lenta: { label: 'Cruz: lenta o con fallos', fill: COLOR.error },
  sin: { label: 'Sin signo: sin medir todavía', fill: '' },
};

function sign(speed: Speed, x: number, y: number): SVGElement[] {
  const line = { stroke: COLOR.lane, 'stroke-width': 1.4, fill: 'none' };
  if (speed === 'rapida') return [svg('circle', { cx: x, cy: y, r: 2.2, fill: COLOR.lane })];
  if (speed === 'regular') return [svg('path', { ...line, d: `M${x - 2.5} ${y}h5` })];
  if (speed === 'lenta') return [svg('path', { ...line, d: `M${x - 2.2} ${y - 2.2}l4.4 4.4M${x + 2.2} ${y - 2.2}l-4.4 4.4` })];
  return [];
}

/** Una muestra suelta para la leyenda. */
export const speedSample = (speed: Speed) =>
  svg(
    'svg',
    { viewBox: '0 0 10 10', class: 'sample', 'aria-hidden': 'true' },
    svg('rect', { x: 0.5, y: 0.5, width: 9, height: 9, rx: 1.5, fill: SPEED_STYLE[speed].fill || COLOR.key }),
    ...sign(speed, 5, 5),
  );

/** `zone`: primera y última tecla que se enmarcan. */
export function keyMap(label: string, speedOf: (midi: number) => Speed = () => 'sin', zone?: [number, number]): SVGSVGElement {
  const keys = Array.from({ length: LAST_KEY - FIRST_KEY + 1 }, (_, i) => FIRST_KEY + i);
  // Primero las blancas, para que las negras queden encima.
  keys.sort((a, b) => Number(keyBox(a)!.black) - Number(keyBox(b)!.black));
  const shapes = keys.flatMap((midi) => {
    const { x, width, black } = keyBox(midi)!;
    const speed = speedOf(midi);
    const height = black ? H * 0.6 : H;
    const fill = SPEED_STYLE[speed].fill || (black ? COLOR.lane : COLOR.key);
    const key = svg('rect', { x: x * W, y: 0, width: width * W, height, fill, stroke: COLOR.muted, 'stroke-width': 0.6 });
    return [key, ...sign(speed, (x + width / 2) * W, height - 6)];
  });
  if (zone) {
    const left = keyBox(zone[0])!.x * W;
    const last = keyBox(zone[1])!;
    const frame = { x: left, y: 0, width: (last.x + last.width) * W - left, height: H };
    shapes.push(svg('rect', { ...frame, fill: 'none', stroke: COLOR.gold, 'stroke-width': 3 }));
  }
  return svg('svg', { viewBox: `-2 -2 ${WHITE_KEYS * W + 4} ${H + 4}`, class: 'key-map', role: 'img', 'aria-label': label }, ...shapes);
}
