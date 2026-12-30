/** Menú de abajo (a la izquierda con el celular en horizontal). */
import { h } from './dom';
import { icon, type IconName } from './icons';

export const TABS: [route: string, text: string, icon: IconName][] = [
  ['', 'Inicio', 'home'],
  ['canciones', 'Canciones', 'names'],
  ['escuela', 'Escuela', 'school'],
  ['progreso', 'Progreso', 'chart'],
  ['ajustes', 'Ajustes', 'settings'],
];

export const isTab = (route: string) => TABS.some(([tab]) => tab === route);

export function navBar(current: string, go: (route: string) => void): HTMLElement {
  return h(
    'nav',
    { className: 'nav', ariaLabel: 'Secciones' },
    ...TABS.map(([route, text, name]) => {
      const button = h('button', { type: 'button', onclick: () => go(route) }, icon(name), h('span', { textContent: text }));
      if (route === current) button.setAttribute('aria-current', 'page');
      return button;
    }),
  );
}
