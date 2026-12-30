import { getChannel, setChannel, type Channel } from '../../midi/connection';
import { GOALS, readGoal, saveGoal } from '../../songs/progress';
import { h } from '../dom';
import { icon, type IconName } from '../icons';
import { pianoStatus } from '../pianoStatus';

export function showSettings(root: HTMLElement) {
  const piano = pianoStatus('row');

  const channel = h(
    'select',
    { id: 'channel', onchange: () => setChannel(channel.value as Channel) },
    h('option', { value: '1', textContent: 'Solo canal 1' }),
    h('option', { value: 'all', textContent: 'Todos los canales' }),
  );
  channel.value = getChannel();

  const goal = h(
    'select',
    { id: 'goal', onchange: () => void saveGoal(Number(goal.value)).catch(console.error) },
    ...GOALS.map((minutes) => h('option', { value: String(minutes), textContent: `${minutes} minutos` })),
  );
  goal.value = String(readGoal());

  /** Una fila: icono, nombre y a la derecha lo que se elige. */
  const row = (name: IconName, control: HTMLSelectElement, label: string) =>
    h(
      'div',
      { className: 'row' },
      h('span', { className: 'row-icon' }, icon(name)),
      h('label', { className: 'row-text', htmlFor: control.id, textContent: label }),
      control,
    );
  const test = h(
    'a',
    { className: 'row', href: './prueba.html' },
    h('span', { className: 'row-icon' }, icon('connect')),
    h('span', { className: 'row-text', textContent: 'Prueba de conexión' }),
    icon('back'),
  );
  const group = (title: string, ...rows: HTMLElement[]) =>
    h('section', {}, h('h2', { textContent: title }), h('div', { className: 'box rows' }, ...rows));

  root.replaceChildren(
    h(
      'main',
      { className: 'page settings-page' },
      h('h1', { textContent: 'Ajustes' }),
      group('Piano', piano.element, row('keys', channel, 'Escuchar del piano'), test),
      group('Práctica', row('chart', goal, 'Meta diaria')),
      h(
        'p',
        { className: 'muted' },
        'Piano grabado: Salamander, de Alexander Holm (recortado), ',
        h('a', { href: 'https://creativecommons.org/licenses/by/3.0/deed.es', target: '_blank', rel: 'noopener', textContent: 'CC BY 3.0' }),
        '.',
      ),
    ),
  );
  return { leave: piano.leave };
}
