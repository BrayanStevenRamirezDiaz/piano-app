/** Estado del piano con el botón para conectarlo: una etiqueta en Inicio y una fila en Ajustes. */
import { connect, isOpen, onState, type ConnectionState } from '../midi/connection';
import { h } from './dom';
import { icon, iconButton } from './icons';

export function pianoLabel({ kind, text }: ConnectionState): { title: string; detail: string } {
  if (kind === 'connected') return { title: 'Piano conectado', detail: text.replace(/^Piano conectado: /, '') };
  if (kind === 'idle') return { title: 'Sin piano conectado', detail: 'Puedes tocar en la pantalla' };
  if (kind === 'warning') return { title: 'Revisa el piano', detail: text };
  return { title: 'Sin piano conectado', detail: text };
}

export function pianoStatus(variant: 'chip' | 'row') {
  const chip = variant === 'chip';
  const title = h(chip ? 'span' : 'strong');
  const detail = h('small');
  const button = iconButton('connect', 'Conectar piano', () => void connect(), 'Conectar');
  const element = h(
    'div',
    { role: 'status' },
    chip ? h('span', { className: 'dot' }) : h('span', { className: 'row-icon' }, icon('keys')),
    chip ? title : h('span', { className: 'row-text' }, title, detail),
    button,
  );
  const leave = onState((state) => {
    const label = pianoLabel(state);
    element.className = `${chip ? 'piano-chip' : 'row'} status ${state.kind}`;
    button.hidden = isOpen(state);
    detail.textContent = label.detail;
    if (!chip) return void (title.textContent = label.title);
    // En la etiqueta cabe una sola cosa: lo que va mal, o que está conectado.
    title.textContent = state.kind === 'connected' || state.kind === 'idle' ? label.title : label.detail;
    element.title = label.detail;
    // Sin conectar, el botón solo ya lo dice.
    element.classList.toggle('plain', state.kind === 'idle');
    button.lastElementChild!.textContent = state.kind === 'idle' ? 'Conectar piano' : 'Conectar';
  });
  return { element, leave };
}
