import { getChannel, setChannel, type Channel } from '../../midi/connection';
import { GOALS, readGoal, saveGoal } from '../../songs/progress';
import { h } from '../dom';
import { pianoStatus } from '../pianoStatus';

export function showSettings(root: HTMLElement) {
  const piano = pianoStatus();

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

  root.replaceChildren(
    h(
      'main',
      { className: 'page' },
      h('h1', { textContent: 'Ajustes' }),
      h(
        'section',
        { className: 'box' },
        h('h2', { textContent: 'Piano' }),
        piano.element,
        h('p', { className: 'field' }, h('label', { htmlFor: 'channel', textContent: 'Escuchar del piano' }), channel),
        h('p', {}, h('a', { className: 'foot-link', href: './prueba.html', textContent: 'Prueba de conexión' })),
      ),
      h(
        'section',
        { className: 'box' },
        h('h2', { textContent: 'Práctica' }),
        h('p', { className: 'field' }, h('label', { htmlFor: 'goal', textContent: 'Meta diaria' }), goal),
      ),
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
