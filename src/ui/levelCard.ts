/** Tarjeta de inicio: el nivel de pianista y lo que falta para el siguiente. */
import type { Awards } from '../songs/medals';
import { h } from './dom';

export function levelCard() {
  const title = h('p');
  const fill = h('span');
  const left = h('small');
  const element = h('section', { className: 'level box', hidden: true }, title, h('div', { className: 'meter' }, fill), left);

  return {
    element,
    show(awards: Awards | undefined) {
      element.hidden = !awards;
      if (!awards) return;
      const { level, done, needed } = awards.level;
      title.textContent = `Nivel ${level} de pianista`;
      fill.style.width = `${(done / needed) * 100}%`;
      left.textContent = `Faltan ${needed - done} puntos para el nivel ${level + 1}`;
    },
  };
}
