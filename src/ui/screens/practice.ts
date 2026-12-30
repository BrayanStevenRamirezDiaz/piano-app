import { echoes, sound } from '../../audio/sound';
import { Combo } from '../../practice/combo';
import { connect, isOpen, onNote, onPedal, onState, useAllChannels } from '../../midi/connection';
import { noteName } from '../../midi/notes';
import { listenComputerKeyboard } from '../../midi/simulated';
import { AUTO_SPEEDS, Practice, type Loop } from '../../practice/engine';
import { fingering } from '../../practice/fingering';
import { ListenQueue, soundingNotes } from '../../practice/listen';
import { DEFAULT_CHOICE, HANDS, SPEEDS, type PracticeChoice } from '../../practice/options';
import { wouldLoseScore } from '../../practice/risk';
import { addPlayed } from '../../songs/level';
import { aids, FADE_LABELS, fadeLap, fadeWrong, LAST_LEVEL, START_FADE, type Fade } from '../../school/fading';
import { saveLesson } from '../../school/store';
import { bestScore, saveScore } from '../../songs/library';
import { newAwards, syncAwards } from '../../songs/medals';
import { onKeyboard, type Note, type Song } from '../../songs/model';
import { ActiveTime, addPracticeTime, liveStars, loadProgress, markPlayed, readGoal, saveMeasure } from '../../songs/progress';
import { button, h } from '../dom';
import { icon, iconButton } from '../icons';
import { KEY_SIZES } from '../layout';
import { drawPedalLane } from '../pedalLane';
import { progressBar } from '../progressBar';
import { createStage } from '../stage';
import { COLOR, HAND_COLOR } from '../theme';
import { keepScreenOn } from '../wakeLock';
import { resultScreen } from './result';

/** Segundos de práctica que se juntan antes de guardarlos. */
const SAVE_EVERY = 5;

export function showPractice(
  root: HTMLElement,
  song: Song,
  back: () => void,
  toSongs: () => void = back,
  choice: PracticeChoice = DEFAULT_CHOICE,
): () => void {
  let hand = Math.max(0, HANDS.findIndex(([id]) => id === choice.hand));
  let speed = Math.max(0, SPEEDS.indexOf(choice.speed));
  let loop: Loop | null = null;
  let auto = false;
  /** Teclas que se apagan, solo al repetir un tramo; null con la función apagada. */
  let fade: Fade | null = null;
  /** True si la vuelta empezó con ayudas quitadas: así no cambia los compases ya dominados. */
  let fadedLap = false;
  let names = localStorage.getItem('piano.names') !== 'off';
  let size = Math.max(0, KEY_SIZES.findIndex((s) => s.id === localStorage.getItem('piano.keySize')));
  let fingersOn = localStorage.getItem('piano.fingers') !== 'off';
  let fingerMap: Map<Note, number> | null = null;
  let practice: Practice;
  /** Mientras se escucha, lo que se ve es esta copia; la práctica queda donde estaba. */
  let listener: Practice | null = null;
  /** Compás que se tocó en la barra mientras se escuchaba: ahí sigue la práctica. */
  let listenJump: number | null = null;
  /** Las notas que ya se mandaron a sonar al escuchar. */
  const queue = new ListenQueue();
  /** Errores por compás desde que se abrió la pantalla, para marcarlos en la barra. */
  const mistakes = new Map<number, number>();
  /** False cuando hay un piano de verdad: él ya suena. */
  let echo = true;
  let summaryShown = false;
  const clock = new ActiveTime();
  const goal = readGoal();
  /** True cuando esta vuelta a la canción ya se sumó a las veces tocada. */
  let counted = false;
  /** Teclas pulsadas y el color con que se ven. */
  const held = new Map<number, string>();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const lastMeasure = song.measures.length - 1;
  const combo = new Combo();
  /** Aciertos que todavía no se han sumado a los guardados. */
  let unsaved = 0;
  /** Compases limpios que había al empezar esta vuelta, para resaltar las estrellas nuevas. */
  let cleanBefore: Promise<number[] | undefined>;
  let closed = false;

  const readAwards = () => syncAwards(goal).catch((cause) => void console.error(cause));
  /** Nivel y medallas que ya había, para anunciar en el resultado solo lo nuevo. */
  let known = readAwards();

  const canvas = h('canvas', { className: 'stage', role: 'img', ariaLabel: 'Notas que caen sobre el teclado' });
  const message = h('p', { className: 'message', ariaLive: 'polite' });
  const score = h('p', { className: 'muted' });
  const status = h('p', { className: 'status', role: 'status' });
  const summary = h('div', { className: 'summary', hidden: true });
  const streak = h('p', { className: 'combo', hidden: true });
  const stage = createStage(canvas);
  /** Guía del pedal, solo si la canción lo trae: no frena ni cambia el puntaje. */
  const pedalLane = song.pedal?.length
    ? h('canvas', { className: 'pedal-lane', role: 'img', ariaLabel: 'Guía del pedal: cuándo pisar' })
    : null;
  /** De dónde se está pisando: el piano o la barra espaciadora. */
  const feet = new Set<'piano' | 'space'>();
  const setFoot = (source: 'piano' | 'space', down: boolean) => void (down ? feet.add(source) : feet.delete(source));

  const readClean = () =>
    loadProgress(song.id)
      .then((progress) => progress?.clean ?? [])
      .catch((cause) => void console.error(cause));

  function showStreak() {
    const { current } = combo;
    // Con uno solo todavía no es una racha.
    streak.hidden = current < 2;
    if (current < 2) return;
    streak.textContent = `${current} seguidos`;
    if (!calm.matches) streak.animate?.([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], 180);
  }

  /** La práctica que se ve ahora: la de escuchar o la de tocar. */
  const shown = () => listener ?? practice;

  /** Corta el sonido, también el programado: al seguir escuchando se vuelve a mandar. */
  function silence() {
    sound.stopAll();
    queue.reset();
  }

  // Preguntas cortas encima del carril: un confirm() del navegador sacaría de la pantalla completa.
  let askTimer = 0;
  let answer = () => {};
  const askText = h('p', { role: 'status' });
  const closeAsk = () => {
    clearTimeout(askTimer);
    ask.hidden = true;
  };
  const askYes = button('', () => {
    closeAsk();
    answer();
  }, 'primary');
  const ask = h('div', { className: 'panel ask', hidden: true }, askText, askYes, button('No', closeAsk));
  /** Hace `action` enseguida, o pregunta antes si borraría el puntaje de esta vuelta. */
  function unlessRisky(text: string, yes: string, action: () => void) {
    if (!wouldLoseScore(practice)) return action();
    askText.textContent = text;
    askYes.textContent = yes;
    answer = action;
    ask.hidden = false;
    clearTimeout(askTimer);
    askTimer = window.setTimeout(closeAsk, 6000);
  }

  function restart() {
    closeAsk();
    saveTime(); // Antes de que la racha de aciertos vuelva a cero.
    silence();
    listener = null;
    listenJump = null;
    practice = new Practice(song, HANDS[hand][0], loop);
    practice.auto = auto;
    practice.onMeasure = (measure, clean) => {
      if (!fadedLap) void saveMeasure(song.id, measure, clean).catch(console.error);
    };
    practice.onLap = fadeAfterLap;
    startFadeLap();
    practice.speed = auto ? AUTO_SPEEDS[0] : SPEEDS[speed];
    summaryShown = false;
    summary.hidden = true;
    combo.reset();
    showStreak();
    stage.sparks.clear();
    cleanBefore = readClean();
    showPause();
    showListen();
    showSpeed();
  }

  const fadeText = h('p', { className: 'muted', role: 'status', hidden: true });
  const fadeButton = button('Teclas que se apagan', () => {
    fade = fade ? null : START_FADE;
    // Al encenderla empieza una vuelta nueva, con todas las ayudas.
    if (fade) return restart();
    fadedLap = false;
    showFade();
  });
  fadeButton.ariaPressed = 'false';
  function showFade() {
    fadeButton.ariaPressed = String(!!fade);
    fadeText.hidden = !fade;
    if (fade) fadeText.textContent = `${FADE_LABELS[fade.level]}. No mires tus manos.`;
  }
  /** Empieza a contar una vuelta nueva. */
  function startFadeLap() {
    if (fade) fade = { ...fade, errors: 0 };
    fadedLap = !!fade && fade.level > 0;
    showFade();
  }
  function fadeAfterLap(complete: boolean) {
    if (!fade) return;
    if (complete) {
      // Una vuelta entera de memoria y sin fallos enciende su estrella en la Escuela.
      if (fade.level === LAST_LEVEL && !fade.errors) void saveLesson('memoria-apagar').catch(console.error);
      fade = fadeLap(fade);
    }
    startFadeLap();
  }
  /** Lo que se deja ver ahora; al escuchar, todo. */
  const help = () => aids(listener ? 0 : (fade?.level ?? 0), echo);

  /** Cambia lo que se ve en un botón con icono y texto. */
  const relabel = (target: HTMLButtonElement, label: string, text: string) => {
    target.ariaLabel = target.title = label;
    target.querySelector('span')!.textContent = text;
  };

  const pauseButton = iconButton('pause', 'Pausa', () => {
    shown().paused = !shown().paused;
    if (shown().paused) silence();
    showPause();
  });
  function showPause() {
    const { paused } = shown();
    pauseButton.ariaLabel = pauseButton.title = pauseButton.dataset.label = paused ? 'Seguir' : 'Pausa';
    pauseButton.ariaPressed = String(paused);
    pauseButton.replaceChildren(icon(paused ? 'play' : 'pause'));
  }

  const listenButton = iconButton('listen', 'Escuchar', () => (listener ? stopListening() : startListening()));
  listenButton.dataset.label = 'Oír';
  function showListen() {
    listenButton.ariaPressed = String(!!listener);
    listenButton.title = listener ? 'Volver a practicar' : 'Escuchar';
  }
  function startListening() {
    sound.unlock();
    silence();
    held.clear();
    stage.clearFlashes();
    stage.sparks.clear();
    // Suenan las dos manos, desde el compás por el que vas.
    listener = new Practice(song, 'both', loop);
    listener.listening = true;
    listener.speed = practice.speed;
    listener.seek(practice.measure);
    showPause();
    showListen();
  }
  /** Al llegar al final no se corta: las últimas notas se apagan solas. */
  function stopListening(cut = true) {
    if (cut) silence();
    if (listenJump !== null) practice.seek(listenJump);
    listener = null;
    listenJump = null;
    showPause();
    showListen();
  }

  /** Salta al compás tocado en la barra. Fuera del tramo que se repite, se quita la repetición. */
  function jump(measure: number) {
    silence();
    stage.clearFlashes();
    stage.sparks.clear();
    if (loop && (measure < loop.from || measure > loop.to)) {
      const listening = listener?.paused;
      const { paused } = practice;
      setLoop(null);
      practice.paused = paused;
      if (listening !== undefined) {
        startListening();
        listener!.paused = listening;
      }
    }
    shown().seek(measure);
    if (listener) listenJump = measure;
    showPause();
  }
  const progress = progressBar(song, (measure) =>
    unlessRisky(`¿Ir al compás ${measure + 1}? Este puntaje no se guardará.`, 'Saltar', () => jump(measure)),
  );

  const handButton = iconButton('hands', HANDS[hand][1], () =>
    unlessRisky('¿Cambiar de mano? Empiezas de nuevo.', 'Cambiar', () => {
      hand = (hand + 1) % HANDS.length;
      relabel(handButton, HANDS[hand][1], HANDS[hand][2]);
      restart();
    }),
  HANDS[hand][2]);
  const speedButton = iconButton('speed', 'Velocidad', () => {
    // Elegir la velocidad a mano apaga la automática y sigue desde la que se veía.
    if (auto) {
      const faster = SPEEDS.findIndex((s) => s > practice.speed);
      speed = Math.max(0, faster);
      setAuto(false);
    } else speed = (speed + 1) % SPEEDS.length;
    practice.speed = SPEEDS[speed];
    if (listener) {
      listener.speed = SPEEDS[speed];
      silence(); // Lo programado iba a la velocidad de antes.
    }
    showSpeed();
  }, `${SPEEDS[speed] * 100}%`);
  function showSpeed() {
    const text = `${practice.speed * 100}%`;
    const label = `Velocidad ${auto ? 'automática ' : ''}${text}`;
    if (speedButton.ariaLabel !== label) relabel(speedButton, label, text);
  }

  const autoButton = button('Velocidad automática', () => {
    setAuto(!auto);
    // Al encenderla empieza una vuelta nueva, al 50%.
    if (auto) return restart();
    practice.speed = SPEEDS[speed];
    if (listener) {
      listener.speed = SPEEDS[speed];
      silence();
    }
    showSpeed();
  });
  function setAuto(on: boolean) {
    auto = on;
    if (practice) practice.auto = on;
    autoButton.ariaPressed = String(on);
  }
  autoButton.ariaPressed = 'false';

  const sizeText = () => `Teclas ${KEY_SIZES[size].label}`;
  const sizeButton = iconButton('keys', sizeText(), () => {
    size = (size + 1) % KEY_SIZES.length;
    relabel(sizeButton, sizeText(), sizeText());
    localStorage.setItem('piano.keySize', KEY_SIZES[size].id);
    stage.resetView(); // Salta al nuevo acercamiento sin animarlo.
  }, sizeText());

  const fromLabel = h('span');
  const toLabel = h('span');
  const move = (end: 'from' | 'to', by: number) => () => {
    if (!loop) return;
    loop[end] = Math.min(lastMeasure, Math.max(0, loop[end] + by));
    if (loop.to < loop.from) loop[end === 'from' ? 'to' : 'from'] = loop[end];
    setLoop(loop);
  };
  const loopPanel = h(
    'div',
    { className: 'panel loop', hidden: true },
    button('−', move('from', -1)), fromLabel, button('+', move('from', 1)),
    button('−', move('to', -1)), toLabel, button('+', move('to', 1)),
    autoButton,
    fadeButton,
    button('Quitar repetición', () => setLoop(null)),
  );
  // Con la repetición puesta, este botón muestra u oculta sus controles.
  const loopButton = iconButton('repeat', 'Repetir tramo', () => {
    if (loop) return void (loopPanel.hidden = !loopPanel.hidden);
    const from = shown().measure;
    unlessRisky('¿Repetir desde aquí? Empiezas de nuevo.', 'Repetir', () =>
      setLoop({ from, to: Math.min(lastMeasure, from + 1) }),
    );
  }, 'Repetir');

  function setLoop(next: Loop | null) {
    loop = next;
    if (!loop) {
      setAuto(false);
      fade = null;
    }
    loopPanel.hidden = !loop;
    loopButton.ariaPressed = String(!!loop);
    relabel(loopButton, loop ? 'Ver o quitar la repetición' : 'Repetir tramo', loop ? `${loop.from + 1}–${loop.to + 1}` : 'Repetir');
    if (loop) {
      fromLabel.textContent = `Desde ${loop.from + 1}`;
      toLabel.textContent = `Hasta ${loop.to + 1}`;
    }
    restart();
  }

  const namesButton = iconButton('names', 'Nombres de las notas', () => {
    names = !names;
    namesButton.ariaPressed = String(names);
    localStorage.setItem('piano.names', names ? 'on' : 'off');
  }, 'Do Re Mi');
  namesButton.ariaPressed = String(names);
  const fingersButton = iconButton('fingers', 'Números de dedos', () => {
    fingersOn = !fingersOn;
    fingersButton.ariaPressed = String(fingersOn);
    localStorage.setItem('piano.fingers', fingersOn ? 'on' : 'off');
  }, 'Dedos');
  fingersButton.ariaPressed = String(fingersOn);
  loopButton.ariaPressed = 'false';

  const fullscreen = iconButton('fullscreen', 'Pantalla completa', () => {
    showSettings(false);
    if (document.fullscreenElement) void document.exitFullscreen();
    else void enterFullscreen();
  }, 'Pantalla completa');
  const restartButton = iconButton('restart', 'Reiniciar', () => {
    showSettings(false);
    mistakes.clear();
    restart();
  }, 'Reiniciar');
  const connectButton = iconButton('connect', 'Conectar piano', () => {
    showSettings(false);
    void connect();
  }, 'Conectar piano');

  const allChannels = button('Escuchar todos los canales', useAllChannels, 'primary');
  allChannels.hidden = true;

  const settings = h(
    'div',
    { className: 'panel settings', id: 'settings', hidden: true },
    sizeButton,
    namesButton,
    fingersButton,
    restartButton,
    fullscreen,
    connectButton,
  );
  const settingsButton = iconButton('settings', 'Ajustes', () => showSettings(settings.hidden === true));
  settingsButton.setAttribute('aria-controls', 'settings');
  settingsButton.dataset.label = 'Ajustes';
  function showSettings(open: boolean) {
    settings.hidden = !open;
    settingsButton.ariaExpanded = String(open);
  }
  showSettings(false);

  function press(midi: number) {
    // Se sigue tocando: los paneles se quitan de encima de las notas.
    closeAsk();
    loopPanel.hidden = true;
    const target = practice.pending().find((t) => t.midi === midi);
    const measure = practice.askedMeasure;
    if (!summaryShown && !listener && !practice.paused) {
      clock.press(performance.now() / 1000);
      if (!counted) {
        counted = true;
        void markPlayed(song.id).catch(console.error);
      }
    }
    const result = summaryShown || listener ? 'ignored' : practice.press(midi);
    if (result === 'wrong') mistakes.set(measure!, (mistakes.get(measure!) ?? 0) + 1);
    if (result === 'wrong' && fade) {
      fade = fadeWrong(fade);
      showFade();
    }
    combo.add(result);
    if (result === 'hit') unsaved++;
    if (result === 'hit' || result === 'wrong') showStreak();
    if (result === 'hit' && !calm.matches) stage.sparks.burst(midi, HAND_COLOR[target!.hand].color);
    const colors = target && HAND_COLOR[target.hand];
    held.set(midi, result === 'wrong' ? COLOR.error : (colors?.shade ?? COLOR.muted));
    if (result === 'hit' || result === 'wrong') {
      const color = result === 'hit' ? colors!.color : COLOR.error;
      stage.flash(midi, color, result === 'hit');
    }
  }

  /** Tecla de la pantalla o del teclado de la PC: suena solo si no hay piano de verdad. */
  function tap(midi: number) {
    if (echo) sound.press(midi);
    press(midi);
  }
  /** Se soltó esa tecla. */
  function lift(midi: number) {
    held.delete(midi);
    sound.release(midi);
  }

  // Tocar las teclas dibujadas hace de piano simulado.
  const keyboardHeight = () => stage.keyboardHeight(KEY_SIZES[size]);
  stage.touchKeys({
    height: keyboardHeight,
    press: tap,
    lift(midi, lifted) {
      // Con el dedo, Chrome activa el audio al levantarlo, no al apoyarlo.
      if (echo && lifted) sound.unlock();
      lift(midi);
    },
    // Con los ajustes abiertos, tocar fuera solo los cierra.
    blocked() {
      if (settings.hidden) return false;
      showSettings(false);
      return true;
    },
  });

  /** Guarda el tiempo y los aciertos que faltan. Se puede llamar las veces que sea. */
  function saveTime(): Promise<unknown> {
    const saving: Promise<unknown>[] = [];
    const seconds = clock.take();
    if (seconds) {
      saving.push(
        addPracticeTime(seconds, new Date(), goal).catch((cause) => {
          clock.giveBack(seconds);
          console.error(cause);
        }),
      );
    }
    const notes = unsaved;
    unsaved = 0;
    if (notes) {
      saving.push(
        addPlayed(notes, combo.best).catch((cause) => {
          unsaved += notes;
          console.error(cause);
        }),
      );
    }
    return Promise.all(saving);
  }

  function showSummary() {
    summaryShown = true;
    counted = false;
    const saved = saveTime();
    showSettings(false);
    const run = practice;
    const results = run.results();
    const { savesScore, jumped } = run;
    // El récord se compara con lo que había antes de guardar este puntaje.
    const best = bestScore(song.id)
      .then(async (old) => {
        if (savesScore) await saveScore(song.id, results.percent);
        return { old };
      })
      .catch((cause) => void console.error(cause));
    const worst = results.hardest[0];
    // Después de guardar el puntaje, el tiempo y las notas.
    const awards = Promise.all([known, best, saved]).then(async ([old]) => {
      const now = await readAwards();
      known = Promise.resolve(now ?? old);
      return old && now ? newAwards(old, now) : undefined;
    });
    void Promise.all([best, cleanBefore, readClean(), awards]).then(([found, before, after, won]) => {
      // Mientras se leía se pudo empezar otra vuelta o salir.
      if (closed || practice !== run || !summaryShown) return;
      summary.replaceChildren(
        resultScreen(
          song,
          { results, savesScore, jumped, best: found?.old, streak: combo.best, before, after: after ?? [], awards: won },
          {
            again: restart,
            practiceWorst: () => setLoop({ from: worst, to: Math.min(lastMeasure, worst + 1) }),
            songs: toSongs,
          },
        ),
      );
      summary.scrollTop = 0;
      summary.hidden = false;
    });
  }

  function updateText() {
    const pending = listener ? [] : practice.pending();
    const list = pending.map((t) => `${noteName(t.midi).slice(0, -1)} (${HAND_COLOR[t.hand].name})`).join(' y ');
    const state = practice.waiting ? 'Esperando' : 'Sigue';
    // Sin nombres, tampoco se dicen aquí abajo.
    const next = pending.length ? (help().names ? `${state}: ${list}` : state) : '';
    const text = shown().paused ? 'En pausa' : listener ? 'Escuchando' : next;
    if (message.textContent !== text) message.textContent = text;
    message.dataset.midi = !listener && practice.waiting ? pending.map((t) => t.midi).join(',') : '';
    const total = `${practice.hits} ${practice.hits === 1 ? 'acierto' : 'aciertos'}, ${practice.errors} ${practice.errors === 1 ? 'error' : 'errores'}`;
    if (score.textContent !== total) score.textContent = total;
  }

  function draw(now: number) {
    const practice = shown();
    const fingers = fingersOn ? (fingerMap ??= fingering(song.notes)) : null;
    const colors = new Map<number, string>();
    // Al escuchar se encienden las teclas que suenan; al practicar, las que hay que tocar.
    const sounding = listener ? soundingNotes(song.notes, listener.time, listener.range) : null;
    for (const note of sounding ?? []) colors.set(note.midi, HAND_COLOR[note.hand].color);
    const shownAids = help();
    if (!listener && shownAids.lights) for (const target of practice.pending()) colors.set(target.midi, HAND_COLOR[target.hand].color);
    for (const [midi, color] of held) colors.set(midi, color);
    stage.draw(now, {
      practice, colors, names: names && shownAids.names, fingers, sounding,
      keyHeight: keyboardHeight(), flashes: !calm.matches, aids: shownAids,
    });
  }

  let frame = 0;
  let last = performance.now();
  function tick(now: number) {
    const seconds = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (listener) {
      listener.advance(seconds);
      // Se programan un poco antes, para que se oigan cuando la nota llega a la línea.
      if (!listener.paused) {
        const { time, speed, range } = listener;
        for (const { note, delay } of queue.take(song.notes, time, speed, sound.latency(), range)) {
          sound.play(note.midi, note.duration / speed, delay);
        }
      }
      if (listener.finished) stopListening(false);
    } else practice.advance(seconds);
    clock.tick(seconds, now / 1000, !listener && !summaryShown && !practice.paused && !practice.finished);
    if (clock.pending >= SAVE_EVERY) saveTime();
    const { time, measure } = shown();
    // Con un salto pendiente desde Escuchar, ya no se va a guardar.
    const earned = liveStars(practice.results(), practice.savesScore && listenJump === null);
    progress.update(Math.max(time, song.measures[measure]), measure, mistakes, earned);
    stage.sparks.advance(seconds);
    showSpeed();
    stage.follow(shown(), KEY_SIZES[size], seconds);
    updateText();
    draw(now);
    if (pedalLane) {
      const at = shown().time;
      // Abajo, solo si el pie está pisando ahora.
      drawPedalLane(pedalLane, at, feet.size ? [{ at: at - 0.5, down: true }] : [], song.pedal!);
    }
    if (practice.finished && !summaryShown) showSummary();
    frame = requestAnimationFrame(tick);
  }

  const skipped = song.notes.filter((n) => !onKeyboard(n.midi)).length;
  root.replaceChildren(
    h(
      'div',
      { className: 'practice' },
      h(
        'div',
        { className: 'top' },
        h(
          'header',
          {},
          iconButton('back', 'Volver', back),
          h('strong', { textContent: song.title }),
          h('div', { className: 'tools' }, pauseButton, listenButton, handButton, speedButton, loopButton, settingsButton),
        ),
        loopPanel,
        settings,
        ask,
      ),
      skipped > 0 && h('p', { className: 'muted', textContent: `${skipped} notas quedan fuera del teclado y no se piden.` }),
      h(
        'div',
        { className: 'lane' },
        progress.element,
        streak,
        canvas,
        h('p', { className: 'rotate', textContent: 'Gira el celular: las teclas se ven más grandes.' }),
      ),
      pedalLane,
      h('footer', {}, message, fadeText, status, allChannels, score),
      summary,
    ),
  );
  restart();
  frame = requestAnimationFrame(tick);

  const stopNotes = onNote((event) => {
    // Las notas del piano nunca se repiten por el celular.
    if (event.type === 'on') press(event.midi);
    else held.delete(event.midi);
  });
  const stopState = onState((state) => {
    // Solo se avisa cuando algo no va bien con el piano.
    status.hidden = state.kind === 'connected';
    status.textContent = state.kind === 'idle' ? 'Sin piano conectado' : state.text;
    status.title = state.text;
    status.className = `status ${state.kind}`;
    connectButton.hidden = isOpen(state);
    allChannels.hidden = state.kind !== 'warning';
    echo = echoes(state);
    if (state.kind === 'empty') held.clear();
  });
  const stopPedal = onPedal((down) => setFoot('piano', down));
  const stopKeyboard = listenComputerKeyboard(tap, lift, (down) => {
    sound.pedal(down);
    setFoot('space', down);
  });
  // Con la pestaña oculta no queda nada sonando.
  const hush = () => {
    if (document.visibilityState !== 'hidden') return;
    silence();
    saveTime();
  };
  document.addEventListener('visibilitychange', hush);

  // Pantalla siempre encendida mientras se practica.
  const letSleep = keepScreenOn();

  return () => {
    closed = true;
    clearTimeout(askTimer);
    // También al salir a medias: lo ganado se guarda antes de que se pueda borrar la canción.
    void saveTime().then(readAwards);
    cancelAnimationFrame(frame);
    stopNotes();
    stopPedal();
    stopState();
    stopKeyboard();
    sound.stopAll();
    document.removeEventListener('visibilitychange', hush);
    letSleep();
    if (document.fullscreenElement) void document.exitFullscreen();
  };
}

/** Pantalla completa y horizontal. Solo funciona como respuesta a un toque. */
export async function enterFullscreen(): Promise<void> {
  try {
    await document.documentElement.requestFullscreen();
    await (screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> }).lock?.('landscape');
  } catch {
    // En la PC no se puede fijar la orientación.
  }
}
