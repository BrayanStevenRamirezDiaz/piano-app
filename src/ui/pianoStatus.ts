/** Estado del piano con el botón para conectarlo. */
import { connect, isOpen, onState } from '../midi/connection';
import { h } from './dom';
import { iconButton } from './icons';

export function pianoStatus() {
  const text = h('p', { className: 'status', role: 'status' });
  const button = iconButton('connect', 'Conectar piano', () => void connect(), 'Conectar');
  const element = h('div', { className: 'piano' }, text, button);
  const leave = onState((state) => {
    text.textContent = state.kind === 'idle' ? 'Sin piano conectado' : state.text;
    text.className = `status ${state.kind}`;
    button.hidden = isOpen(state);
  });
  return { element, leave };
}
