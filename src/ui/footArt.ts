/** Dibujo de un pie de lado sobre el pedal. Con la clase `down` baja la punta. */
import { svg } from './icons';
import { COLOR } from './theme';

export function footArt(): SVGSVGElement {
  const line = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  return svg(
    'svg',
    { viewBox: '0 0 100 76', class: 'foot', 'aria-hidden': 'true' },
    // Suelo y base del pedal.
    svg('path', { ...line, d: 'M4 68H96', stroke: COLOR.muted, 'stroke-width': 2 }),
    svg('path', { ...line, d: 'M58 68h30v-4H62z', stroke: COLOR.muted, 'stroke-width': 2 }),
    svg('path', { ...line, class: 'lever', d: 'M52 58L92 50', stroke: COLOR.light, 'stroke-width': 4 }),
    // Pierna y zapato, con el talón apoyado.
    svg('path', {
      class: 'shoe',
      d: 'M22 4h20l2 34c10 4 24 3 32 8c4 3 3 8-2 9L32 67H22c-4 0-5-3-4-7z',
      fill: COLOR.panel,
      stroke: COLOR.white,
      'stroke-width': 2,
      'stroke-linejoin': 'round',
    }),
    svg('circle', { cx: 26, cy: 67, r: 3.5, fill: COLOR.gold }),
  );
}
