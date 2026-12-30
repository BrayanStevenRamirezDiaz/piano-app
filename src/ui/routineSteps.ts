/** La rutina en pantalla: la tarjeta de la Escuela y la barra mientras se hace un paso. */
import { drillById } from '../school/drills';
import { lessonById } from '../school/lessons';
import { nextStep, routine, stepOfRoute, type Step } from '../school/routine';
import { loadSchool, saveSkip, type School } from '../school/store';
import { SAVED_EVENT } from '../school/tally';
import { dayKey, readGoal } from '../songs/progress';
import { button, h } from './dom';
import { GAMES, type Game } from './screens/memory';

const today = (school: School) => routine(school, readGoal(), dayKey(new Date()));

const titleOf = ({ id, route }: Step) => {
  const key = route.slice(route.indexOf('-') + 1);
  if (id === 'pedal') return lessonById(key)!.title;
  return id === 'memoria' ? GAMES[key as Game].title : drillById(key)!.title;
};

/** Minutos y segundos ya hechos, sin pasarse de lo propuesto. */
const clock = ({ seconds, minutes }: Step) => {
  const done = Math.floor(Math.min(seconds, minutes * 60));
  return `${Math.floor(done / 60)}:${String(done % 60).padStart(2, '0')} de ${minutes} min`;
};

export function routineCard(school: School, open: (route: string) => void): HTMLElement {
  const steps = today(school);
  const next = nextStep(steps);
  const started = steps.some((s) => s.seconds > 0 || s.state !== 'pendiente');
  const state = (s: Step) =>
    s.state === 'listo' ? 'Listo' : s.state === 'saltado' ? 'Saltado' : s.seconds ? clock(s) : `${s.minutes} min`;
  return h(
    'section',
    { className: 'routine box' },
    h('h2', { textContent: 'Rutina de hoy' }),
    h(
      'ol',
      { className: 'lessons' },
      ...steps.map((s) =>
        h(
          'li',
          {},
          h(
            'button',
            { type: 'button', className: s === next ? 'next' : '', onclick: () => open(s.route) },
            h('span', {}, h('strong', { textContent: s.name }), h('small', { textContent: titleOf(s) })),
            h('span', { className: 'state', textContent: state(s) }),
          ),
        ),
      ),
    ),
    next
      ? button(started ? 'Seguir' : 'Empezar', () => open(next.route), 'primary')
      : h('p', { textContent: 'Rutina de hoy terminada. ¡Muy bien!' }),
  );
}

/** Barra sobre la pantalla del paso: cuánto falta, saltar o seguir, y salir. */
export function routineBar(route: string, open: (route: string) => void, quit: () => void) {
  const label = h('p', { role: 'status' });
  /** Se vuelve a leer al tocar: lo guardado pudo cambiar. */
  async function advance() {
    let school = await loadSchool();
    const steps = today(school);
    const current = steps.find((s) => s.id === stepOfRoute(route)) ?? steps[0];
    if (current.state === 'pendiente') {
      await saveSkip(dayKey(new Date()), current.id);
      school = await loadSchool();
    }
    const next = nextStep(today(school), current.id);
    if (next) open(next.route);
    else quit();
  }
  const move = button('Saltar', () => void advance().catch(console.error));
  const element = h('div', { className: 'routine-bar' }, label, move, button('Salir', quit));
  let closed = false;

  async function refresh() {
    const steps = today(await loadSchool());
    if (closed) return;
    const found = steps.findIndex((s) => s.id === stepOfRoute(route));
    const at = Math.max(0, found);
    const step = steps[at];
    const done = step.state === 'listo';
    label.textContent = `Rutina ${at + 1} de ${steps.length} · ${step.name} · ${done ? '¡Listo!' : clock(step)}`;
    move.textContent = done ? 'Siguiente' : 'Saltar';
    move.className = done ? 'primary' : '';
  }
  const update = () => void refresh().catch(console.error);
  document.addEventListener(SAVED_EVENT, update);
  update();

  return {
    element,
    leave() {
      closed = true;
      document.removeEventListener(SAVED_EVENT, update);
    },
  };
}
