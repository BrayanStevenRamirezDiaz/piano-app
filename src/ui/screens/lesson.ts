/** Una lección en tres momentos: mira, prueba y hazlo bien. */
import { echoes, sound } from '../../audio/sound';
import { onNote, onPedal, onState, setPedalInvert, useAllChannels } from '../../midi/connection';
import { listenComputerKeyboard } from '../../midi/simulated';
import { Practice } from '../../practice/engine';
import { LESSONS, type Lesson } from '../../school/lessons';
import type { PedalMove } from '../../school/pedal';
import { createRun, type Mode, type Run } from '../../school/run';
import { saveLesson } from '../../school/store';
import { createTally } from '../../school/tally';
import type { Song } from '../../songs/model';
import { laterAwards } from '../awards';
import { button, h } from '../dom';
import { footArt } from '../footArt';
import { iconButton } from '../icons';
import { KEY_SIZES } from '../layout';
import { drawPedalLane } from '../pedalLane';
import { pianoStatus } from '../pianoStatus';
import { createStage } from '../stage';
import { COLOR, HAND_COLOR } from '../theme';
import { keepScreenOn } from '../wakeLock';

/** Teclas grandes, con todo lo de la lección a la vista para que el teclado casi no se mueva. */
const KEYS = { ...KEY_SIZES[0], minSpan: 11, ahead: Infinity };
/** De dónde puede venir el pedal. */
type Source = 'piano' | 'space' | 'screen';

const seconds = () => performance.now() / 1000;

/** Las notas de la lección como canción, para verlas caer. */
const asSong = (lesson: Lesson): Song => ({
  id: `leccion-${lesson.id}`,
  title: lesson.title,
  measures: [0],
  notes: lesson.steps.flatMap((step, i) => step.map((midi) => ({ midi, start: i * 2, duration: 1.6, hand: 'right' as const }))),
});

export function showLesson(root: HTMLElement, lesson: Lesson, back: () => void, openLesson: (id: string) => void): () => void {
  const number = LESSONS.indexOf(lesson);
  const next = LESSONS[number + 1];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** La pasada en curso; null mientras no se está tocando. */
  let run: Run | null = null;
  let practice: Practice | null = null;
  /** False cuando hay un piano de verdad: él ya suena. */
  let echo = true;
  const feet = new Set<Source>();
  let moves: PedalMove[] = [];
  /** Lo último que mandó el pedal del piano, para saber si llega al revés. */
  let lastRaw: boolean | null = null;
  /** Teclas pulsadas. */
  const held = new Set<number>();
  let frame = 0;
  let closed = false;

  const tally = createTally('pedal');
  /** Lo que se está guardando y puede dar una medalla. */
  let writes: Promise<unknown>[] = [];
  /** El primer cambio limpio se anota una vez. */
  let changed = false;
  const save = (id: string) => void writes.push(saveLesson(id).catch(console.error));

  const phase = h('p', { className: 'muted' });
  const body = h('div', { className: 'lesson-body' });
  const prompt = h('p', { className: 'prompt' });
  const feedback = h('p', { role: 'status' });
  const count = h('p', { className: 'muted' });
  const canvas = h('canvas', { className: 'stage', role: 'img', ariaLabel: 'Teclas que hay que tocar', tabIndex: -1 });
  const stage = createStage(canvas);
  const foot = footArt();
  const lane = h('canvas', { className: 'pedal-lane', role: 'img' });
  const piano = pianoStatus('chip');
  const allChannels = button('Escuchar todos los canales', useAllChannels);
  allChannels.hidden = true;

  /** Suma las tres formas de pisar: basta con una. */
  function setFoot(source: Source, down: boolean) {
    const was = feet.size > 0;
    if (down) feet.add(source);
    else feet.delete(source);
    const is = feet.size > 0;
    pedalButton.ariaPressed = String(is);
    if (is === was) return;
    const at = seconds();
    moves.push({ at, down: is });
    moves = moves.slice(-40);
    foot.classList.toggle('down', is);
    lane.ariaLabel = is ? 'Pedal pisado' : 'Pedal arriba';
    if (echo) sound.pedal(is);
    if (run && !run.done) tally.press(at);
    run?.pedal(is, at);
  }

  const pedalButton = h('button', { type: 'button', className: 'pedal-button', textContent: 'Pedal (mantén pulsado)' });
  pedalButton.ariaPressed = 'false';
  pedalButton.onpointerdown = (event) => {
    pedalButton.setPointerCapture?.(event.pointerId);
    setFoot('screen', true);
  };
  pedalButton.onpointerup = () => {
    sound.unlock();
    setFoot('screen', false);
  };
  pedalButton.onpointercancel = pedalButton.onlostpointercapture = pedalButton.onblur = () => setFoot('screen', false);
  pedalButton.onkeydown = pedalButton.onkeyup = (event) => {
    if (event.code !== 'Space' && event.code !== 'Enter') return;
    event.preventDefault();
    setFoot('screen', event.type === 'keydown');
  };
  pedalButton.oncontextmenu = (event) => event.preventDefault();

  /** Pone la falsa canción al día con la lección. */
  function follow() {
    while (run && practice && practice.currentStep < run.index) {
      const at = practice.stepTimes[practice.currentStep];
      practice.time = Math.max(practice.time, at);
      for (const { midi } of practice.pending()) practice.press(midi);
    }
  }

  function press(midi: number) {
    held.add(midi);
    if (!run || run.done) return;
    const wanted = run.pending().includes(midi);
    const wrong = !wanted && lesson.steps[run.index] && !lesson.steps[run.index].includes(midi);
    tally.press(seconds());
    if (wanted) tally.answer('hit');
    else if (wrong) tally.answer('wrong');
    run.noteOn(midi, seconds());
    follow();
    if (wanted) {
      stage.flash(midi, HAND_COLOR.right.color, true);
      if (!calm.matches) stage.sparks.burst(midi, HAND_COLOR.right.color);
    } else if (wrong) stage.flash(midi, COLOR.error, false);
  }
  function release(midi: number) {
    held.delete(midi);
    run?.noteOff(midi, seconds());
    follow();
  }
  /** Tecla de la pantalla o del teclado de la PC: suena solo si no hay piano de verdad. */
  function tap(midi: number) {
    if (echo) sound.press(midi);
    press(midi);
  }
  function lift(midi: number) {
    sound.release(midi);
    release(midi);
  }
  const keyboardHeight = () => stage.keyboardHeight(KEYS);
  stage.touchKeys({
    height: keyboardHeight,
    press: tap,
    lift(midi, lifted) {
      if (echo && lifted) sound.unlock();
      lift(midi);
    },
  });

  function show(label: string, ...children: (Node | false)[]) {
    phase.textContent = label;
    body.replaceChildren(...children.filter((c): c is Node => !!c));
  }
  const center = (...children: (Node | false)[]) => h('div', { className: 'lesson-center' }, ...children.filter((c): c is Node => !!c));
  const text = (content: string, className = '') => h('p', { textContent: content, className });

  function look() {
    run = null;
    show(
      'Mira',
      center(
        footArt(),
        ...lesson.intro.map((line) => text(line)),
        piano.element,
        button('Probar', () => {
          sound.unlock();
          // Con piano, la primera lección comprueba antes que el pedal llegue bien.
          if (lesson.kind === 'meet' && !echo) calibrate();
          else play('try');
        }, 'primary'),
      ),
    );
  }

  /** Comprueba que el pedal llegue, y si llega al revés. */
  function calibrate() {
    run = null;
    lastRaw = null;
    show(
      'Prueba',
      center(
        foot,
        text('Primero quita el pie del pedal.'),
        text('Ahora písalo y no lo sueltes. Con el pie abajo, toca el botón.'),
        button('Ya lo pisé', () => {
          if (lastRaw === null) return silent();
          const inverted = !lastRaw;
          setPedalInvert(inverted);
          if (inverted) reversed();
          else play('try');
        }, 'primary'),
      ),
    );
  }

  function reversed() {
    show(
      'Prueba',
      center(
        text('Tu pedal llega al revés. Ya lo corregí en la app.', 'big'),
        text('Si el piano suena sostenido con el pie arriba: apaga el piano, desconecta el pedal y vuelve a conectarlo. No lo pises mientras enciendes.'),
        button('Seguir', () => play('try'), 'primary'),
      ),
    );
  }

  /** El pedal no mandó nada: qué revisar. */
  function silent() {
    show(
      'Prueba',
      center(
        text('No me llegó nada del pedal.', 'big'),
        h(
          'ol',
          {},
          h('li', { textContent: 'El cable del pedal va en el conector SUSTAIN, atrás del piano. Conéctalo con el piano apagado.' }),
          h('li', { textContent: 'En el piano, la función del pedal debe ser "sustain" (sostener).' }),
          h('li', { textContent: 'El piano puede mandar por otro canal: toca "Escuchar todos los canales".' }),
        ),
        button('Escuchar todos los canales', useAllChannels),
        button('Probar otra vez', calibrate, 'primary'),
      ),
    );
  }

  function play(mode: Mode) {
    run = createRun(lesson, mode);
    practice = lesson.steps.length ? new Practice(asSong(lesson)) : null;
    moves = feet.size ? [{ at: seconds(), down: true }] : [];
    if (feet.size) run.pedal(true, seconds());
    held.clear();
    stage.sparks.clear();
    stage.clearFlashes();
    stage.resetView();
    const main =
      mode === 'try'
        ? button('Hazlo bien', () => play('test'), 'primary')
        : button('Empezar de nuevo', () => play('test'));
    show(
      mode === 'try' ? 'Prueba: a tu ritmo' : 'Hazlo bien: ahora cuenta',
      h('div', { className: 'lesson-say' }, prompt, feedback, count, allChannels),
      h('div', { className: 'lesson-stage' }, practice ? canvas : foot),
      lane,
      h('div', { className: 'lesson-actions' }, pedalButton, main),
    );
    // El foco sale del botón, para que el espacio haga de pedal.
    (practice ? canvas : body).focus({ preventScroll: true });
  }

  function result() {
    const { passed, good, total, tip } = run!.result();
    run = null;
    if (passed) save(lesson.id);
    const won = tally.won(...writes);
    writes = [];
    show(
      'Resultado',
      center(
        text(passed ? '¡Lección superada!' : 'Casi. Prueba otra vez', 'big'),
        lesson.kind !== 'pulse' && text(`${good} de ${total} bien`),
        text(tip),
        laterAwards(won),
        !!next && button('Siguiente lección', () => openLesson(next.id), passed ? 'primary' : ''),
        button('Repetir', () => play('test'), passed && next ? '' : 'primary'),
      ),
    );
  }

  /** Solo toca la página cuando algo cambia, para no repetir los avisos. */
  const write = (element: HTMLElement, value: string) => {
    if (element.textContent !== value) element.textContent = value;
  };

  let last = performance.now();
  function tick(now: number) {
    const elapsed = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    tally.tick(elapsed, now / 1000, !!run && !run.done);
    if (run) {
      const at = seconds();
      run.tick(at);
      if (run.changed && !changed) {
        changed = true;
        save('logro-cambio');
      }
      follow();
      write(prompt, run.done && run.mode === 'try' ? '¡Muy bien! Ahora hazlo bien' : run.prompt);
      write(feedback, run.feedback?.text ?? '');
      feedback.className = run.feedback?.ok ? 'ok' : 'bad';
      write(count, `${run.count} de ${run.total}`);
      if (practice) {
        practice.advance(elapsed);
        stage.sparks.advance(elapsed);
        stage.follow(practice, KEYS, elapsed);
        const colors = new Map<number, string>();
        for (const midi of run.pending()) colors.set(midi, HAND_COLOR.right.color);
        for (const midi of held) colors.set(midi, HAND_COLOR.right.shade);
        stage.draw(now, { practice, colors, names: true, fingers: null, sounding: null, keyHeight: keyboardHeight(), flashes: !calm.matches });
      }
      // Con movimiento reducido la franja avanza a saltos.
      drawPedalLane(lane, calm.matches ? Math.ceil(at * 2) / 2 : at, moves, run.guide(at));
      if (run.done && run.mode === 'test') result();
    }
    frame = requestAnimationFrame(tick);
  }

  body.tabIndex = -1;
  root.replaceChildren(
    h(
      'main',
      { className: 'lesson' },
      h('header', {}, iconButton('back', 'Volver', back), h('h1', { textContent: `${number + 1}. ${lesson.title}` }), phase),
      body,
    ),
  );
  look();
  frame = requestAnimationFrame(tick);

  const stopNotes = onNote((event) => (event.type === 'on' ? press(event.midi) : release(event.midi)));
  const stopPedal = onPedal((down, raw) => {
    lastRaw = raw;
    setFoot('piano', down);
  });
  const stopState = onState((state) => {
    echo = echoes(state);
    pedalButton.hidden = !echo;
    allChannels.hidden = state.kind !== 'warning';
  });
  const stopKeyboard = listenComputerKeyboard(tap, lift, (down) => setFoot('space', down));
  const letSleep = keepScreenOn();
  // Con la pestaña oculta no queda nada sonando ni pisado.
  const hush = () => {
    if (document.visibilityState !== 'hidden') return;
    setFoot('screen', false);
    sound.stopAll();
    void tally.save();
  };
  document.addEventListener('visibilitychange', hush);

  return () => {
    if (closed) return;
    closed = true;
    tally.leave();
    run = null;
    cancelAnimationFrame(frame);
    stopNotes();
    stopPedal();
    stopState();
    stopKeyboard();
    piano.leave();
    letSleep();
    document.removeEventListener('visibilitychange', hush);
    sound.stopAll();
  };
}
