/** Teclado de memoria: encontrar teclas, saltos a ciegas y el mapa de lo que cuesta. */
import { echoes, sound } from '../../audio/sound';
import { createVoice, spokenName } from '../../audio/voice';
import { onNote, onState, useAllChannels } from '../../midi/connection';
import { FIRST_KEY, LAST_KEY, noteName } from '../../midi/notes';
import { listenComputerKeyboard } from '../../midi/simulated';
import {
  answer, grade, HOME, JUMPS, jumpQuestion, nextJump, passedRound, pick, QUESTIONS, record, ROUND, speed, whiteFrom,
  type Jump, type Question, type Speed, type Stats,
} from '../../school/finder';
import { loadSchool, saveLesson, saveMemory } from '../../school/store';
import { createTally } from '../../school/tally';
import { laterAwards } from '../awards';
import { button, h } from '../dom';
import { iconButton } from '../icons';
import { keyMap, SPEED_STYLE, speedSample } from '../keyMap';
import { KEY_SIZES } from '../layout';
import { pianoStatus } from '../pianoStatus';
import { createStage } from '../stage';
import { COLOR, HAND_COLOR } from '../theme';
import { keepScreenOn } from '../wakeLock';

export type Game = 'negras' | 'blancas' | 'todas' | 'saltos';

export const GAMES: Record<Game, { title: string; learn: string; intro: string[] }> = {
  negras: {
    title: 'Grupos de 2 y 3 negras',
    learn: 'La guía para no perderte',
    intro: [
      'Las teclas negras van en grupos de 2 y de 3. Con ellos se encuentra todo lo demás.',
      'Vale en cualquier octava: toca todas las negras de un grupo.',
    ],
  },
  blancas: {
    title: 'Encuentra las blancas',
    learn: 'Do, Re, Mi, Fa, Sol, La y Si',
    intro: ['La app pide una nota y tú la tocas.', 'Vale en cualquier octava.'],
  },
  todas: {
    title: 'Encuentra cualquier tecla',
    learn: 'Las 61, cada una en su sitio',
    intro: [
      'Ahora importa la zona: toca la nota en la octava que se marca en el dibujo.',
      'Una octava va de un Do hasta el Si siguiente.',
    ],
  },
  saltos: {
    title: 'Saltos a ciegas',
    learn: 'Desde el Do central, cada vez más lejos',
    intro: ['Pon un dedo en el Do central. Después salta a la tecla que se pide.', 'Aquí importa la tecla exacta.'],
  },
};
const ORDER = Object.keys(GAMES) as Game[];

/** Dónde está cada blanca respecto de las negras. */
const HINTS: Record<number, string> = {
  0: 'a la izquierda del grupo de 2 negras',
  2: 'entre las 2 negras',
  4: 'a la derecha del grupo de 2 negras',
  5: 'a la izquierda del grupo de 3 negras',
  7: 'entre la primera y la segunda del grupo de 3',
  9: 'entre la segunda y la tercera del grupo de 3',
  11: 'a la derecha del grupo de 3 negras',
};

/** Solo el teclado, todo lo alto que quepa. */
const KEYS = { ...KEY_SIZES[0], share: 1, max: 220 };
/** Cuánto se ve el "¡Bien!" antes de la siguiente. */
const PAUSE = 900;

const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
const shortName = (midi: number) => noteName(midi).slice(0, -1);

/** La octava de una tecla, contada como se ve en el teclado: de la 1 (izquierda) a la 5. */
function zoneOf(midi: number): { from: number; to: number; text: string } {
  if (midi === LAST_KEY) return { from: 84, to: LAST_KEY, text: 'En la última tecla de la derecha' };
  const from = midi - (midi % 12);
  const middle = from === HOME ? ' (la del Do central)' : '';
  return { from, to: from + 11, text: `En la octava ${from / 12 - 2} de 5, desde la izquierda${middle}` };
}

export function showMemory(root: HTMLElement, game: Game, back: () => void, open: (route: string) => void): () => void {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const voice = createVoice();
  const tally = createTally('memoria');
  /** Lo que se está guardando y puede dar una medalla. */
  let writes: Promise<unknown>[] = [];
  const save = (id: string) => void writes.push(saveLesson(id).catch(console.error));
  let speaking = localStorage.getItem('piano.voice') === 'on';
  let stats: Stats = {};
  let jump: Jump = { index: 0, streak: 0 };
  /** La ronda en curso; null mientras no se está jugando. */
  let playing: {
    question: Question;
    /** En los saltos, antes hay que poner el dedo en el Do central. */
    waitingHome: boolean;
    pressed: number[];
    failed: boolean;
    startedAt: number;
    /** Cuándo pasar a la siguiente; null mientras se busca. */
    nextAt: number | null;
    count: number;
    clean: number;
    times: number[];
    /** Las que no salieron a la primera. */
    missed: Set<string>;
    /** True al completar el salto más largo. */
    jumped: boolean;
  } | null = null;
  let echo = true;
  const held = new Map<number, string>();
  let frame = 0;
  let closed = false;

  const phase = h('p', { className: 'muted' });
  const body = h('div', { className: 'lesson-body' });
  const prompt = h('p', { className: 'ask-note', role: 'status' });
  const detail = h('p', { className: 'muted' });
  const feedback = h('p', { className: 'bad', role: 'status' });
  const noVoice = h('p', { className: 'muted', textContent: 'Este celular no tiene voz en español: lee el nombre.' });
  const zone = h('div', { className: 'zone' });
  const canvas = h('canvas', { className: 'stage', role: 'img', ariaLabel: 'Teclado', tabIndex: -1 });
  const stage = createStage(canvas);
  const piano = pianoStatus('chip');
  const allChannels = button('Escuchar todos los canales', useAllChannels);
  allChannels.hidden = true;

  const voiceButton = button('Voz', () => {
    speaking = !speaking;
    localStorage.setItem('piano.voice', speaking ? 'on' : 'off');
    showVoice();
    if (speaking) say();
    else voice.stop();
  });
  function showVoice() {
    voiceButton.ariaPressed = String(speaking);
    const mute = speaking && !voice.ready();
    noVoice.hidden = !mute;
    prompt.classList.toggle('huge', mute);
  }

  /** Lo que se pide, en palabras para decirlo. */
  const spoken = (q: Question) =>
    q.pcs.length > 1 ? `${q.pcs.length === 2 ? 'Dos' : 'Tres'} negras` : spokenName(q.midi ?? HOME + q.pcs[0]);
  function say() {
    if (!speaking || !playing || playing.nextAt !== null) return;
    voice.say(playing.waitingHome ? 'Do central' : spoken(playing.question));
  }

  /** Escribe la pregunta y deja a la vista el tramo de teclado que hace falta. */
  function describe() {
    const { question, waitingHome } = playing!;
    zone.replaceChildren();
    if (game === 'negras' || game === 'blancas') {
      prompt.textContent = game === 'negras' ? `Las ${question.pcs.length} negras juntas` : shortName(HOME + question.pcs[0]);
      detail.textContent = 'En cualquier octava';
      stage.look([48, 71], 14);
    } else if (game === 'todas') {
      const at = zoneOf(question.midi!);
      prompt.textContent = shortName(question.midi!);
      detail.textContent = at.text;
      zone.replaceChildren(keyMap(`Zona marcada. ${at.text}`, undefined, [at.from, at.to]));
      stage.look([at.from, at.to], 9);
    } else {
      const far = JUMPS[jump.index];
      prompt.textContent = waitingHome ? 'Do central' : shortName(question.midi!);
      detail.textContent = waitingHome
        ? 'Pon el dedo ahí y tócalo'
        : question.midi! > HOME
          ? `Salta ${far} blancas a la derecha →`
          : `← Salta ${far} blancas a la izquierda`;
      stage.look([whiteFrom(HOME, -far), whiteFrom(HOME, far)], 11);
    }
  }

  const showMoment = (label: string, ...children: Node[]) => {
    phase.textContent = label;
    body.replaceChildren(...children);
  };
  const center = (...children: (Node | false)[]) =>
    h('div', { className: 'lesson-center' }, ...children.filter((c): c is Node => !!c));
  const text = (content: string, className = '') => h('p', { textContent: content, className });

  const startButton = button('Empezar', start, 'primary');
  /** Hasta leer lo guardado no se empieza, para no pisar los tiempos de antes. */
  startButton.disabled = true;
  function look() {
    playing = null;
    showMoment(
      'Mira',
      center(
        ...GAMES[game].intro.map((line) => text(line)),
        text('Mira la pantalla y no tus manos. La app no puede comprobarlo.', 'muted'),
        piano.element,
        voiceButton,
        noVoice,
        startButton,
      ),
    );
    showVoice();
  }

  function start() {
    sound.unlock();
    playing = {
      question: QUESTIONS.negras[0],
      waitingHome: false,
      pressed: [],
      failed: false,
      startedAt: 0,
      nextAt: null,
      count: 0,
      clean: 0,
      times: [],
      missed: new Set(),
      jumped: false,
    };
    held.clear();
    stage.clearFlashes();
    stage.sparks.clear();
    showMoment(
      '',
      h('div', { className: 'lesson-say' }, prompt, detail, feedback, noVoice, allChannels),
      zone,
      h('div', { className: 'lesson-stage' }, canvas),
      h('div', { className: 'lesson-actions' }, button('No sé', giveUp), voiceButton, button('Salir', look)),
    );
    showVoice();
    ask();
    canvas.focus({ preventScroll: true });
  }

  function ask() {
    const now = playing!;
    const previous = now.count ? now.question : null;
    if (game === 'saltos') {
      let question = jumpQuestion(jump.index);
      // No repite el mismo destino dos veces seguidas: salta al otro lado.
      if (question.id === previous?.id) question = jumpQuestion(jump.index, () => (question.midi! > HOME ? 0 : 1));
      now.question = question;
    } else now.question = pick(QUESTIONS[game], stats, Math.random, previous?.id);
    Object.assign(now, { waitingHome: game === 'saltos', pressed: [], failed: false, nextAt: null, startedAt: performance.now() });
    feedback.textContent = '';
    phase.textContent = `${now.count + 1} de ${ROUND}`;
    describe();
    say();
  }

  /** Falló o no sabe: se enseña la tecla, para que la aprenda. */
  function giveUp() {
    const now = playing;
    if (!now || now.nextAt !== null || now.waitingHome) return;
    now.failed = true;
    const where = game === 'blancas' ? `: está ${HINTS[now.question.pcs[0]]}` : '';
    feedback.textContent = `Toca la tecla dorada${where}`;
  }

  function press(midi: number) {
    const now = playing;
    if (!now || now.nextAt !== null) return;
    tally.press(performance.now() / 1000);
    const hit = () => {
      held.set(midi, HAND_COLOR.right.shade);
      stage.flash(midi, HAND_COLOR.right.color, true);
      if (!calm.matches) stage.sparks.burst(midi, HAND_COLOR.right.color);
    };
    const miss = () => {
      held.set(midi, COLOR.error);
      stage.flash(midi, COLOR.error, false);
    };
    if (now.waitingHome) {
      if (midi !== HOME) return miss();
      hit();
      now.waitingHome = false;
      now.startedAt = performance.now();
      describe();
      return say();
    }
    const out = answer(now.question, now.pressed, midi);
    // Repetir una tecla del grupo ya tocada no es otra nota acertada.
    const repeated = now.pressed.includes(midi);
    now.pressed = out.pressed;
    if (!repeated) tally.answer(out.result === 'bien' || out.result === 'sigue' ? 'hit' : 'wrong');
    if (out.result === 'sigue') return hit();
    if (out.result !== 'bien') {
      miss();
      giveUp();
      const wrong = out.result === 'otra-zona' ? 'Es esa nota, pero en otra octava.' : `Esa es ${shortName(midi)}.`;
      feedback.textContent = `${wrong} ${feedback.textContent}`;
      return;
    }
    hit();
    done(midi);
  }

  function done(midi: number) {
    const now = playing!;
    const at = performance.now();
    const took = at - now.startedAt;
    const { question, failed } = now;
    // Lo que se pidió y, si valía cualquier octava, también las teclas que se usaron.
    const ids = new Set([question.id, ...(question.midi === undefined ? now.pressed : [midi]).map((key) => `k${key}`)]);
    const changed: Stats = {};
    for (const id of ids) stats[id] = changed[id] = record(stats[id], took, failed);
    if (game === 'saltos') {
      jump = nextJump(jump, !failed);
      if (jump.index === JUMPS.length) {
        jump = { index: JUMPS.length - 1, streak: 0 };
        now.jumped = true;
        save('memoria-saltos');
      }
    }
    writes.push(saveMemory(changed, game === 'saltos' ? jump.index : undefined).catch(console.error));
    now.count++;
    if (failed) now.missed.add(game === 'negras' ? `las ${question.pcs.length} negras` : shortName(midi));
    else {
      now.clean++;
      now.times.push(took);
    }
    now.nextAt = at + PAUSE;
    feedback.textContent = failed ? 'Ahora sí' : `¡Bien! ${seconds(took)}`;
  }

  function result() {
    const { clean, times, missed, jumped, count } = playing!;
    playing = null;
    const mean = times.length ? times.reduce((sum, t) => sum + t, 0) / times.length : null;
    const passed = game === 'saltos' ? jumped : mean !== null && passedRound(game, clean, mean);
    if (passed && game !== 'saltos') save(`memoria-${game}`);
    const won = tally.won(...writes);
    writes = [];
    const next = ORDER[ORDER.indexOf(game) + 1];
    showMoment(
      'Resultado',
      center(
        text(passed ? '¡Superado!' : 'Bien. Sigue practicando', 'big'),
        text(`A la primera: ${clean} de ${count}`),
        mean !== null && text(`Tiempo medio: ${seconds(mean)}`),
        game === 'saltos' &&
          !jumped &&
          text(`Vas por saltos de ${JUMPS[jump.index]} blancas. Se supera con los de ${JUMPS[JUMPS.length - 1]}.`, 'muted'),
        text(missed.size ? `Repasa: ${[...missed].slice(0, 4).join(', ')}.` : 'Ninguna fallada. Ahora busca más velocidad.'),
        laterAwards(won),
        button('Otra ronda', start, passed ? '' : 'primary'),
        passed && !!next && button(`Sigue: ${GAMES[next].title}`, () => open(`memoria-${next}`), 'primary'),
        button('Ver mi mapa', () => open('mapa')),
      ),
    );
  }

  /** Teclas pintadas: el Do central en los saltos, la respuesta si se falló y lo que se pulsa. */
  function colors() {
    const map = new Map<number, string>();
    if (game === 'saltos') map.set(HOME, COLOR.light);
    const { question, failed } = playing!;
    if (failed) {
      for (let midi = FIRST_KEY; midi <= LAST_KEY; midi++) {
        if (question.midi !== undefined ? midi === question.midi : question.pcs.includes(midi % 12)) map.set(midi, COLOR.gold);
      }
    }
    for (const [midi, color] of held) map.set(midi, color);
    return map;
  }

  let last = performance.now();
  function tick(now: number) {
    const elapsed = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    tally.tick(elapsed, now / 1000, !!playing);
    if (playing) {
      stage.sparks.advance(elapsed);
      // Los nombres salen solo al enseñar la respuesta.
      stage.draw(now, {
        practice: null, colors: colors(), names: playing.failed, fingers: null, sounding: null,
        keyHeight: stage.keyboardHeight(KEYS), flashes: !calm.matches,
      });
      if (playing.nextAt !== null && performance.now() >= playing.nextAt) {
        if (playing.count >= ROUND || playing.jumped) result();
        else ask();
      }
    }
    frame = requestAnimationFrame(tick);
  }

  /** Tecla de la pantalla o de la PC: suena solo sin piano de verdad. */
  function tap(midi: number) {
    if (echo) sound.press(midi);
    press(midi);
  }
  function lift(midi: number) {
    sound.release(midi);
    held.delete(midi);
  }
  stage.touchKeys({
    height: () => stage.keyboardHeight(KEYS),
    press: tap,
    lift(midi, lifted) {
      if (echo && lifted) sound.unlock();
      lift(midi);
    },
  });

  root.replaceChildren(
    h(
      'main',
      { className: 'lesson memory' },
      h('header', {}, iconButton('back', 'Volver', back), h('h1', { textContent: GAMES[game].title }), phase),
      body,
    ),
  );
  look();
  frame = requestAnimationFrame(tick);

  void loadSchool()
    .then((saved) => {
      stats = { ...saved.memory?.stats };
      jump = { index: Math.min(JUMPS.length - 1, saved.memory?.jump ?? 0), streak: 0 };
    })
    .catch(console.error)
    .finally(() => (startButton.disabled = false));

  const stopVoice = voice.onReady(() => {
    showVoice();
    say();
  });
  const stopNotes = onNote((event) => (event.type === 'on' ? press(event.midi) : void held.delete(event.midi)));
  const stopState = onState((state) => {
    echo = echoes(state);
    allChannels.hidden = state.kind !== 'warning';
  });
  const stopKeyboard = listenComputerKeyboard(tap, lift);
  const letSleep = keepScreenOn();
  // El rato con la pestaña oculta no cuenta como tardanza.
  const hush = () => {
    if (document.visibilityState === 'hidden') {
      voice.stop();
      sound.stopAll();
      void tally.save();
    } else if (playing) playing.startedAt = performance.now();
  };
  document.addEventListener('visibilitychange', hush);

  return () => {
    if (closed) return;
    closed = true;
    tally.leave();
    playing = null;
    cancelAnimationFrame(frame);
    voice.stop();
    stopVoice();
    stopNotes();
    stopState();
    stopKeyboard();
    piano.leave();
    letSleep();
    document.removeEventListener('visibilitychange', hush);
    sound.stopAll();
  };
}

export function showMap(root: HTMLElement, back: () => void): () => void {
  const holder = h('div', { className: 'map-scroll' });
  const summary = h('div');
  root.replaceChildren(
    h(
      'main',
      { className: 'page map-page' },
      h('header', { className: 'map-head' }, iconButton('back', 'Volver', back), h('h1', { textContent: 'Mapa de tu teclado' })),
      holder,
      h(
        'ul',
        { className: 'legend' },
        ...(Object.keys(SPEED_STYLE) as Speed[]).map((s) => h('li', {}, speedSample(s), SPEED_STYLE[s].label)),
      ),
      summary,
    ),
  );

  function show(stats: Stats) {
    const found = grade(stats);
    const names = (keys: number[]) => (keys.length ? `${keys.length} (${keys.map(noteName).join(', ')})` : '0');
    const lines = [
      `Rápidas: ${found.rapida.length}`,
      `Regulares: ${names(found.regular)}`,
      `Lentas o con fallos: ${names(found.lenta)}`,
      `Sin medir: ${found.sin}`,
    ];
    holder.replaceChildren(keyMap(`Tu teclado. ${lines.join('. ')}`, (midi) => speed(stats[`k${midi}`])));
    summary.replaceChildren(
      ...lines.map((line) => h('p', { textContent: line })),
      h('p', { className: 'muted', textContent: 'El número es la octava: Do4 es el Do central.' }),
    );
  }
  show({});
  void loadSchool()
    .then((saved) => show(saved.memory?.stats ?? {}))
    .catch(console.error);
  return () => {};
}
