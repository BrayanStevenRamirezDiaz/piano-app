/** El aviso de medallas y niveles ganados, en los resultados. */
import type { Medal } from '../songs/medals';
import { h } from './dom';
import { icon } from './icons';

export interface Won {
  level: number | undefined;
  medals: Medal[];
}

const items = (won: Won | undefined) => {
  const award = (text: string) => h('li', {}, icon('medal'), h('span', { textContent: text }));
  return [
    ...(won?.level ? [award(`Subiste al nivel ${won.level}`)] : []),
    ...(won?.medals.map((m) => award(`Medalla: ${m.name}`)) ?? []),
  ];
};

/** La lista, o false si no se ganó nada. */
export function awardList(won: Won | undefined): HTMLElement | false {
  const list = items(won);
  return list.length > 0 && h('ul', { className: 'awards' }, ...list);
}

/** En la Escuela no se espera a guardar: la lista aparece cuando se sabe. */
export function laterAwards(won: Promise<Won | undefined>): HTMLElement {
  const list = h('ul', { className: 'awards', hidden: true, role: 'status' });
  void won.then((found) => {
    list.append(...items(found));
    list.hidden = !list.children.length;
  });
  return list;
}
