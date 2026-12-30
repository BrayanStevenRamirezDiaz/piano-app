import { echoes, sound } from '../../audio/sound';
import { Combo } from '../../practice/combo';
import { connect, isOpen, onNote, onState, useAllChannels } from '../../midi/connection';
import { noteName } from '../../midi/notes';
import { listenComputerKeyboard } from '../../midi/simulated';
import { AUTO_SPEEDS, Practice, type Loop } from '../../practice/engine';
import { fingering } from '../../practice/fingering';
import { ListenQueue, soundingNotes } from '../../practice/listen';
import { DEFAULT_CHOICE, HANDS, SPEEDS, type PracticeChoice } from '../../practice/options';
import { wouldLoseScore } from '../../practice/risk';
import { addPlayed } from '../../songs/level';
import { bestScore, saveScore } from '../../songs/library';
import { newAwards, syncAwards } from '../../songs/medals';
import { onKeyboard, type Note, type Song } from '../../songs/model';
import { ActiveTime, addPracticeTime, liveStars, loadProgress, markPlayed, readGoal, saveMeasure } from '../../songs/progress';
import { button, h } from '../dom';
import { drawFlash, drawNotes } from '../fallingNotes';
import { icon, iconButton } from '../icons';
import { drawKeyboard } from '../keyboard';
import { KEY_SIZES, keyAt, viewFor, WHITE_KEYS, type View } from '../layout';
import { progressBar } from '../progressBar';
import { Sparks } from '../sparks';
import { spacing, type Spacing } from '../spacing';
import { COLOR, HAND_COLOR } from '../theme';
import { resultScreen } from './result';

/** Milisegundos que dura el color de una tecla acertada o equivocada. */
const FLASH = 260;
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
  let view: View | null = null;
  let falling: Spacing | null = null;
  let summaryShown = false;
  const clock = new ActiveTime();
  const goal = readGoal();
  /** True cuando esta vuelta a la canción ya se sumó a las veces tocada. */
  let counted = false;
  /** Teclas pulsadas y el color con que se ven. */
  const held = new Map<number, string>();
  const flashes = new Map<number, { color: string; until: number; hit: boolean }>();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const lastMeasure = song.measures.length - 1;
  const combo = new Combo();
  /** Aciertos que todavía no se han sumado a los guardados. */
  let unsaved = 0;
  const sparks = new Sparks();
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
    practice.onMeasure = (measure, clean) => void saveMeasure(song.id, measure, clean).catch(console.error);
    practice.speed = auto ? AUTO_SPEEDS[0] : SPEEDS[speed];
    summaryShown = false;
    summary.hidden = true;
    combo.reset();
    showStreak();
    sparks.clear();
    cleanBefore = readClean();
    showPause();
    showListen();
    showSpeed();
  }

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
    flashes.clear();
    sparks.clear();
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
    flashes.clear();
    sparks.clear();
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
    view = null; // Salta al nuevo acercamiento sin animarlo.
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
    if (!loop) setAuto(false);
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
    combo.add(result);
    if (result === 'hit') unsaved++;
    if (result === 'hit' || result === 'wrong') showStreak();
    if (result === 'hit' && !calm.matches) sparks.burst(midi, HAND_COLOR[target!.hand].color);
    const colors = target && HAND_COLOR[target.hand];
    held.set(midi, result === 'wrong' ? COLOR.error : (colors?.shade ?? COLOR.muted));
    if (result === 'hit' || result === 'wrong') {
      const color = result === 'hit' ? colors!.color : COLOR.error;
      flashes.set(midi, { color, until: performance.now() + FLASH, hit: result === 'hit' });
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
  const pointers = new Map<number, number>();
  const keyboardHeight = () => Math.min(KEY_SIZES[size].max, canvas.clientHeight * KEY_SIZES[size].share);
  canvas.onpointerdown = (event) => {
    // Con los ajustes abiertos, tocar fuera solo los cierra.
    if (!settings.hidden) return showSettings(false);
    const box = canvas.getBoundingClientRect();
    const top = box.height - keyboardHeight();
    const y = event.clientY - box.top;
    if (!view || y < top) return;
    const x = view.left + ((event.clientX - box.left) / box.width) * (view.right - view.left);
    const midi = keyAt(x, (y - top) / keyboardHeight());
    if (midi === null) return;
    pointers.set(event.pointerId, midi);
    tap(midi);
  };
  canvas.onpointerup = canvas.onpointercancel = canvas.onpointerleave = (event) => {
    const midi = pointers.get(event.pointerId);
    if (midi !== undefined) {
      // Con el dedo, Chrome activa el audio al levantarlo, no al apoyarlo.
      if (echo && event.type === 'pointerup') sound.unlock();
      lift(midi);
    }
    pointers.delete(event.pointerId);
  };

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
    const next = pending.length ? `${practice.waiting ? 'Esperando' : 'Sigue'}: ${list}` : '';
    const text = shown().paused ? 'En pausa' : listener ? 'Escuchando' : next;
    if (message.textContent !== text) message.textContent = text;
    message.dataset.midi = !listener && practice.waiting ? pending.map((t) => t.midi).join(',') : '';
    const total = `${practice.hits} ${practice.hits === 1 ? 'acierto' : 'aciertos'}, ${practice.errors} ${practice.errors === 1 ? 'error' : 'errores'}`;
    if (score.textContent !== total) score.textContent = total;
  }

  function moveView(seconds: number) {
    const practice = shown();
    const soon = song.notes
      .filter((n) => practice.required(n) && n.start + n.duration >= practice.time - 0.3 && n.start <= practice.time + KEY_SIZES[size].ahead)
      .map((n) => n.midi);
    const target = viewFor([...soon, ...practice.pending().map((t) => t.midi)], KEY_SIZES[size].minSpan);
    if (!view) view = target ?? { left: 0, right: WHITE_KEYS };
    else if (target) {
      const ease = 1 - Math.exp(-seconds * 4);
      view = { left: view.left + (target.left - view.left) * ease, right: view.right + (target.right - view.right) * ease };
    }
  }

  function draw(now: number) {
    const ratio = window.devicePixelRatio || 1;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const practice = shown();
    const fingers = fingersOn ? (fingerMap ??= fingering(song.notes)) : null;
    const colors = new Map<number, string>();
    // Al escuchar se encienden las teclas que suenan; al practicar, las que hay que tocar.
    const sounding = listener ? soundingNotes(song.notes, listener.time, listener.range) : [];
    for (const note of sounding) colors.set(note.midi, HAND_COLOR[note.hand].color);
    if (!listener) for (const target of practice.pending()) colors.set(target.midi, HAND_COLOR[target.hand].color);
    for (const [midi, color] of held) colors.set(midi, color);
    for (const [midi, flash] of flashes) {
      if (flash.until < now) flashes.delete(midi);
      else colors.set(midi, flash.color);
    }
    const lane = height - keyboardHeight();
    // Solo se recalcula al empezar otra práctica o al cambiar el alto del carril.
    if (falling?.practice !== practice || falling.height !== lane) falling = spacing(practice, lane);
    const bars = drawNotes(ctx, falling, view!, width, names, fingers);
    const keyFingers = new Map<number, number>();
    for (const note of listener ? sounding : bars.filter((b) => b.state === 'ahora').map((b) => b.note)) {
      const finger = fingers?.get(note);
      if (finger) keyFingers.set(note.midi, finger);
    }
    if (!calm.matches) {
      for (const [midi, flash] of flashes) {
        if (flash.hit) drawFlash(ctx, view!, width, lane, midi, Math.min(1, (flash.until - now) / FLASH));
      }
    }
    drawKeyboard(ctx, view!, width, lane, height - lane, colors, names, keyFingers);
    sparks.draw(ctx, view!, width, lane - 3);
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
    sparks.advance(seconds);
    showSpeed();
    moveView(seconds);
    updateText();
    draw(now);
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
      h('footer', {}, message, status, allChannels, score),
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
  const stopKeyboard = listenComputerKeyboard(tap, lift);
  // Con la pestaña oculta no queda nada sonando.
  const hush = () => {
    if (document.visibilityState !== 'hidden') return;
    silence();
    saveTime();
  };
  document.addEventListener('visibilitychange', hush);

  // Pantalla siempre encendida mientras se practica.
  let lock: WakeLockSentinel | null = null;
  const keepAwake = async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      const next = await navigator.wakeLock?.request('screen');
      if (closed) void next?.release();
      else lock = next ?? null;
    } catch {
      // Sin permiso o batería baja: la pantalla se apaga como siempre.
    }
  };
  document.addEventListener('visibilitychange', keepAwake);
  void keepAwake();

  return () => {
    closed = true;
    clearTimeout(askTimer);
    // También al salir a medias: lo ganado se guarda antes de que se pueda borrar la canción.
    void saveTime().then(readAwards);
    cancelAnimationFrame(frame);
    stopNotes();
    stopState();
    stopKeyboard();
    sound.stopAll();
    document.removeEventListener('visibilitychange', hush);
    document.removeEventListener('visibilitychange', keepAwake);
    void lock?.release();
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
