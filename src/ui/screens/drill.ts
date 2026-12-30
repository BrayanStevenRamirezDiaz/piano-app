/** Un ejercicio de dedos: mira, elige la etapa y toca; al final se mide la vuelta. */
import { createMetronome } from '../../audio/metronome';
import { echoes, sound } from '../../audio/sound';
import { onNote, onState, useAllChannels } from '../../midi/connection';
import { listenComputerKeyboard } from '../../midi/simulated';
import { aids, FADE_LABELS, fadeLap, fadeWrong, LAST_LEVEL, START_FADE, type Fade } from '../../school/fading';
import { createRound, DRILLS, drillSong, STAGE_NAMES, stageKey, type Drill, type Round, type StageId } from '../../school/drills';
import { measure } from '../../school/evenness';
import { loadSchool, saveLesson, saveTempo, type School } from '../../school/store';
import { stepOfRoute } from '../../school/routine';
import { createTally } from '../../school/tally';
import { createRest, nextTempo, START, type Tempo } from '../../school/tempo';
import type { Note } from '../../songs/model';
import { laterAwards } from '../awards';
import { button, h } from '../dom';
import { handArt } from '../handArt';
import { iconButton } from '../icons';
import { KEY_SIZES } from '../layout';
import { pianoStatus } from '../pianoStatus';
import { createStage } from '../stage';
import { COLOR, HAND_COLOR } from '../theme';
import { keepScreenOn } from '../wakeLock';

const KEYS = { ...KEY_SIZES[0], minSpan: 11, ahead: 3 };
const seconds = () => performance.now() / 1000;
/** El descanso se cuenta entre todos los ejercicios. */
const rest = createRest();

export function showDrill(root: HTMLElement, drill: Drill, back: () => void, openDrill: (id: string) => void): () => void {
  const next = DRILLS[DRILLS.indexOf(drill) + 1];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const metronome = createMetronome();
  const tally = createTally(stepOfRoute(`dedos-${drill.id}`)!);
  let wantsClick = false;
  let school: School = { passed: {} };
  let tempo: Tempo = START;
  /** La vuelta en curso y su etapa; null mientras no se está tocando. */
  let playing: { round: Round; stage: StageId; fingers: Map<Note, number>; faded: boolean } | null = null;
  /** Teclas que se apagan; null con la función apagada. El nivel vale para una etapa. */
  let fade: Fade | null = null;
  let fadedStage: StageId | null = null;
  let looking = true;
  let echo = true;
  /** Teclas pulsadas y con qué color se pintan. */
  const held = new Map<number, string>();
  let frame = 0;
  let closed = false;

  const phase = h('p', { className: 'muted' });
  const body = h('div', { className: 'lesson-body' });
  body.tabIndex = -1;
  const prompt = h('p', { className: 'prompt', textContent: 'Toca lo pintado con el dedo del número' });
  const feedback = h('p', { className: 'bad', role: 'status' });
  const count = h('p', { className: 'muted' });
  const canvas = h('canvas', { className: 'stage', role: 'img', ariaLabel: 'Teclas que hay que tocar, con el número del dedo', tabIndex: -1 });
  const stage = createStage(canvas);
  const piano = pianoStatus('chip');
  const allChannels = button('Escuchar todos los canales', useAllChannels);
  allChannels.hidden = true;

  function press(midi: number, velocity: number | null) {
    if (!playing || playing.round.done) return;
    const { round } = playing;
    const hand = round.practice.pending().find((t) => t.midi === midi)?.hand;
    const at = seconds();
    rest.note(at);
    const result = round.press(midi, at, velocity);
    tally.press(at);
    if (result === 'hit' || result === 'wrong') tally.answer(result);
    held.set(midi, HAND_COLOR[hand ?? 'right'].shade);
    if (result === 'hit') {
      const color = HAND_COLOR[hand!].color;
      feedback.textContent = '';
      stage.flash(midi, color, true);
      if (!calm.matches) stage.sparks.burst(midi, color);
    } else if (result === 'wrong') {
      if (fade) fade = fadeWrong(fade);
      feedback.textContent = aids(fade?.level ?? 0, echo).lights ? 'Esa no es. Busca la tecla pintada' : 'Esa no es';
      stage.flash(midi, COLOR.error, false);
    }
  }
  const release = (midi: number) => void held.delete(midi);
  /** Tecla de la pantalla o de la PC: suena solo sin piano de verdad, y no mide la fuerza. */
  function tap(midi: number) {
    if (echo) sound.press(midi);
    press(midi, null);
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

  const only = (children: (Node | false)[]) => children.filter((c): c is Node => !!c);
  function show(label: string, ...children: Node[]) {
    phase.textContent = label;
    body.replaceChildren(...children);
  }
  const center = (...children: (Node | false)[]) => h('div', { className: 'lesson-center' }, ...only(children));
  const text = (content: string, className = '') => h('p', { textContent: content, className });
  const passed = (id: StageId) => stageKey(drill, id) in school.passed;

  const fadeButton = button('Teclas que se apagan', () => {
    fade = fade ? null : START_FADE;
    fadedStage = null;
    fadeButton.ariaPressed = String(!!fade);
    look();
    fadeButton.focus({ preventScroll: true });
  });
  fadeButton.ariaPressed = 'false';

  function look() {
    playing = null;
    looking = true;
    metronome.stop();
    const following = drill.stages.find((s) => !passed(s));
    show(
      'Mira',
      center(
        drill.group === 'mano' && handArt(),
        ...drill.intro.map((line) => text(line)),
        text(`Velocidad: ${tempo.bpm} notas por minuto. La app te espera.`, 'muted'),
        piano.element,
        h(
          'div',
          { className: 'drill-stages' },
          ...drill.stages.map((s) => {
            const element = button(`${STAGE_NAMES[s]}${passed(s) ? ' ✓' : ''}`, () => play(s), s === following ? 'primary' : '');
            if (passed(s)) element.ariaLabel = `${STAGE_NAMES[s]}, superada`;
            return element;
          }),
        ),
        fadeButton,
        !!fade && text('Cada vuelta sin fallos quita una ayuda. Toca sin mirar tus manos.', 'muted'),
      ),
    );
  }

  const clickButton = button('Metrónomo', () => {
    wantsClick = !wantsClick;
    clickButton.ariaPressed = String(wantsClick);
    if (wantsClick) metronome.start(tempo.bpm);
    else metronome.stop();
  });
  clickButton.ariaPressed = 'false';

  function play(id: StageId) {
    sound.unlock();
    looking = false;
    const round = createRound(drillSong(drill, id, tempo.bpm));
    if (fade) fade = id === fadedStage ? { ...fade, errors: 0 } : START_FADE;
    fadedStage = id;
    const faded = !!fade && fade.level > 0;
    playing = { round, stage: id, fingers: new Map(round.practice.song.notes.map((n) => [n, n.finger!])), faded };
    prompt.textContent = faded ? `${FADE_LABELS[fade!.level]}: no mires tus manos` : 'Toca lo pintado con el dedo del número';
    held.clear();
    feedback.textContent = '';
    stage.sparks.clear();
    stage.clearFlashes();
    stage.resetView();
    if (wantsClick) metronome.start(tempo.bpm);
    show(
      `${STAGE_NAMES[id]} · ${tempo.bpm}`,
      h('div', { className: 'lesson-say' }, prompt, feedback, count, allChannels),
      h('div', { className: 'lesson-stage' }, canvas),
      h('div', { className: 'lesson-actions' }, clickButton, button('Empezar de nuevo', () => play(id)), button('Otra etapa', look)),
    );
    canvas.focus({ preventScroll: true });
  }

  function result() {
    const { round, stage: id, faded } = playing!;
    playing = null;
    metronome.stop();
    const out = measure(round.hits, round.wrong, round.steps, 60 / tempo.bpm);
    const before = tempo.bpm;
    const writes: Promise<unknown>[] = [];
    const save = (id: string) => void writes.push(saveLesson(id).catch(console.error));
    // Con ayudas apagadas la velocidad no se mueve: un fallo de memoria no es de los dedos.
    if (!faded) {
      tempo = nextTempo(tempo, out);
      writes.push(saveTempo(drill.id, tempo).catch(console.error));
    }
    if (fade) {
      // Una vuelta entera de memoria y sin fallos enciende su estrella.
      if (fade.level === LAST_LEVEL && !fade.errors) save('memoria-apagar');
      fade = fadeLap(fade);
    }
    if (out.good) {
      school.passed[stageKey(drill, id)] = Date.now();
      save(stageKey(drill, id));
    }
    const won = tally.won(...writes);
    const pause = rest.due;
    if (pause) rest.reset();
    const following = drill.stages.find((s) => !passed(s));
    const speed = faded
      ? 'La velocidad no cambia mientras hay ayudas apagadas.'
      : tempo.bpm > before
        ? `Subimos la velocidad a ${tempo.bpm}.`
        : tempo.bpm < before
          ? `Bajamos la velocidad a ${tempo.bpm}.`
          : tempo.streak
            ? 'Una vuelta buena más y subimos la velocidad.'
            : `Seguimos en ${tempo.bpm}.`;
    const even = (ok: boolean) => (ok ? 'parejo' : 'desparejo');
    const time = out.timing === null ? 'sin medir' : even(out.evenTime);
    const force = out.force === null ? 'sin medir (hace falta el piano)' : even(out.evenForce);
    show(
      'Resultado',
      center(
        text(out.good ? '¡Etapa superada!' : 'Casi. Prueba otra vez', 'big'),
        text(out.errors === 0 ? 'Ninguna tecla equivocada' : `Teclas equivocadas: ${out.errors}`),
        text(`Tiempo: ${time}. Fuerza: ${force}.`),
        text(out.tip),
        text(speed, 'muted'),
        laterAwards(won),
        !!fade && text(`La próxima vuelta: ${FADE_LABELS[fade.level].toLowerCase()}.`),
        pause && text('Llevas un rato: descansa un minuto y sacude las manos.', 'bad'),
        button('Repetir', () => play(id), out.good ? '' : 'primary'),
        !!following && following !== id && button(`Sigue: ${STAGE_NAMES[following]}`, () => play(following), out.good ? 'primary' : ''),
        !following && !!next && button(`Sigue: ${next.title}`, () => openDrill(next.id), 'primary'),
        button('Ver etapas', look),
      ),
    );
  }

  let last = performance.now();
  function tick(now: number) {
    const elapsed = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    tally.tick(elapsed, now / 1000, !!playing);
    if (playing) {
      const { round, fingers } = playing;
      const { practice } = round;
      const progress = `${practice.currentStep} de ${round.steps}`;
      if (count.textContent !== progress) count.textContent = progress;
      practice.advance(elapsed);
      stage.sparks.advance(elapsed);
      stage.follow(practice, KEYS, elapsed);
      const help = aids(fade?.level ?? 0, echo);
      const colors = new Map<number, string>();
      if (help.lights) for (const { midi, hand } of practice.pending()) colors.set(midi, HAND_COLOR[hand].color);
      for (const [midi, color] of held) colors.set(midi, color);
      stage.draw(now, {
        practice, colors, names: help.names, fingers, sounding: null,
        keyHeight: keyboardHeight(), flashes: !calm.matches, aids: help,
      });
      if (round.done) result();
    }
    frame = requestAnimationFrame(tick);
  }

  root.replaceChildren(
    h(
      'main',
      { className: 'lesson drill' },
      h('header', {}, iconButton('back', 'Volver', back), h('h1', { textContent: drill.title }), phase),
      body,
      h('p', { className: 'care', textContent: 'Si te duele, para.' }),
    ),
  );
  look();
  frame = requestAnimationFrame(tick);

  void loadSchool()
    .then((saved) => {
      if (closed) return;
      school = saved;
      tempo = saved.tempo?.[drill.id] ?? START;
      if (looking) look();
    })
    .catch(console.error);

  const stopNotes = onNote((event) => (event.type === 'on' ? press(event.midi, event.velocity) : release(event.midi)));
  const stopState = onState((state) => {
    echo = echoes(state);
    allChannels.hidden = state.kind !== 'warning';
  });
  const stopKeyboard = listenComputerKeyboard(tap, lift);
  const letSleep = keepScreenOn();
  // Con la pestaña oculta no queda nada sonando.
  const hush = () => {
    if (document.visibilityState !== 'hidden') return;
    wantsClick = false;
    clickButton.ariaPressed = 'false';
    metronome.stop();
    sound.stopAll();
    void tally.save();
  };
  document.addEventListener('visibilitychange', hush);

  return () => {
    if (closed) return;
    closed = true;
    tally.leave();
    playing = null;
    cancelAnimationFrame(frame);
    metronome.close();
    stopNotes();
    stopState();
    stopKeyboard();
    piano.leave();
    letSleep();
    document.removeEventListener('visibilitychange', hush);
    sound.stopAll();
  };
}
