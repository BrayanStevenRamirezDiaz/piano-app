/** Iconos dibujados en el código, sin librerías. */
import { h } from './dom';

/** Crea un elemento SVG. */
export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number>,
  ...children: Node[]
): SVGElementTagNameMap[K] {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
}

/** Trazos sobre un cuadro de 24 x 24. */
const PATHS = {
  back: 'M15 5l-7 7 7 7',
  pause: 'M9 5v14M15 5v14',
  play: 'M8 5l11 7-11 7z',
  hands:
    'M8 13V6a1.5 1.5 0 013 0v5-6.5a1.5 1.5 0 013 0V11V6a1.5 1.5 0 013 0v8c0 4-2.5 7-6 7s-4.5-2-7-7c-.5-1.5 1-2.5 2.3-1.2z',
  speed: 'M4 18a9 9 0 1116 0M12 15l4-5',
  repeat: 'M17 3l3 3-3 3M20 6H8a4 4 0 00-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 004-4v-1',
  settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5v5M8 14.5v5',
  restart: 'M4 12a8 8 0 102.5-5.8M4 4v5h5',
  fullscreen: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  connect: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4',
  names: 'M9 18V5l10-2v12M9 18a3 2.5 0 11-6 0 3 2.5 0 016 0M19 15a3 2.5 0 11-6 0 3 2.5 0 016 0',
  keys: 'M3 5h18v14H3zM9 12v7M15 12v7M8 5v7h2V5M14 5v7h2V5',
  listen: 'M4 17v-4a8 8 0 0116 0v4M4 14h3v6H4zM17 14h3v6h-3z',
  fingers: 'M12 3a9 9 0 110 18 9 9 0 010-18zM10 10l2.5-2v9',
  star: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z',
  import: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  search: 'M10.5 4a6.5 6.5 0 110 13 6.5 6.5 0 010-13zM15.5 15.5L20 20',
  trash: 'M4 7h16M10 3h4M6 7l1 14h10l1-14M10 11v6M14 11v6',
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6',
  chart: 'M5 20v-7M12 20V5M19 20v-10M3 20h18',
  close: 'M6 6l12 12M18 6L6 18',
  school: 'M12 4l10 5-10 5L2 9zM6 11.5V17c3 2.5 9 2.5 12 0v-5.5',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
  stop: 'M7 7h10v10H7z',
  medal: 'M12 9a6 6 0 110 12 6 6 0 010-12zM8.5 10L5 3h5l2 6M15.5 10L19 3h-5l-2 6',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 018 0v3',
};
export type IconName = keyof typeof PATHS;

export const icon = (name: IconName) =>
  svg('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' }, svg('path', { d: PATHS[name] }));

/** Botón con icono. `label` es su nombre para lectores de pantalla; `text`, lo que se ve junto al icono. */
export function iconButton(name: IconName, label: string, onclick: () => void, text = '', className = '') {
  const element = h('button', { type: 'button', ariaLabel: label, title: label, onclick, className });
  element.append(icon(name), text && h('span', { textContent: text }));
  return element;
}

/** Tres estrellas, con `count` encendidas. */
export function starRow(count: number, className = '') {
  const element = h('span', { className: `stars ${className}`, role: 'img', ariaLabel: `${count} de 3 estrellas` });
  for (let i = 0; i < 3; i++) {
    const star = icon('star');
    if (i < count) star.classList.add('on');
    element.append(star);
  }
  return element;
}
