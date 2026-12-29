/** Tarjeta de inicio: lo practicado hoy, la racha y la meta. */
import { dayKey, streak, type Days } from '../songs/progress';
import { h } from './dom';
import { svg } from './icons';

const RADIUS = 22;
const LENGTH = 2 * Math.PI * RADIUS;

export function todayCard(goals: number[], goal: number, onGoal: (goal: number) => void) {
  const circle = (className: string) => svg('circle', { cx: 28, cy: 28, r: RADIUS, class: className });
  const done = circle('ring-done');
  const ring = svg('svg', { viewBox: '0 0 56 56', class: 'ring', 'aria-hidden': 'true' }, circle('ring-back'), done);
  const time = h('p', { className: 'today-time', textContent: 'Hoy:' });
  const days = h('p', { className: 'muted', textContent: ' ' });
  const select = h(
    'select',
    { ariaLabel: 'Meta diaria', onchange: () => onGoal(Number(select.value)) },
    ...goals.map((minutes) => h('option', { value: String(minutes), textContent: `Meta: ${minutes} min` })),
  );
  select.value = String(goal);

  return {
    element: h('section', { className: 'today' }, ring, h('div', { className: 'today-text' }, time, days), select),
    show(saved: Days, goal: number) {
      const now = new Date();
      const seconds = saved[dayKey(now)]?.seconds ?? 0;
      const part = Math.min(1, seconds / (goal * 60));
      const count = streak(saved, goal, now);
      time.textContent = `Hoy: ${Math.floor(seconds / 60)} de ${goal} minutos`;
      days.textContent = `${count} ${count === 1 ? 'día seguido' : 'días seguidos'}`;
      done.setAttribute('stroke-dasharray', `${part * LENGTH} ${LENGTH}`);
      done.setAttribute('visibility', part ? 'visible' : 'hidden');
      ring.classList.toggle('met', part >= 1);
    },
  };
}
