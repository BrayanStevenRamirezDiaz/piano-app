import { connect, isOpen, onNote, onState } from '../../midi/connection';
import { noteName } from '../../midi/notes';
import { listenComputerKeyboard } from '../../midi/simulated';
import { Practice, type HandChoice, type Loop } from '../../practice/engine';
import { saveScore } from '../../songs/library';
import { onKeyboard, type Song } from '../../songs/model';
import { button, h } from '../dom';
import { drawFlash, drawNotes } from '../fallingNotes';
import { icon, iconButton } from '../icons';
import { drawKeyboard } from '../keyboard';
import { KEY_SIZES, keyAt, viewFor, WHITE_KEYS, type View } from '../layout';
import { spacing, type Spacing } from '../spacing';
import { COLOR, HAND_COLOR } from '../theme';

const HANDS: [HandChoice, string, string][] = [
  ['both', 'Ambas manos', 'Ambas'],
  ['right', 'Solo derecha', 'Derecha'],
  ['left', 'Solo izquierda', 'Izquierda'],
];
const SPEEDS = [0.25, 0.5, 0.75, 1];
/** Milisegundos que dura el color de una tecla acertada o equivocada. */
const FLASH = 260;

export function showPractice(root: HTMLElement, song: Song, back: () => void): () => void {
  let hand = 0;
  let speed = 2;
  let loop: Loop | null = null;
  let names = localStorage.getItem('piano.names') !== 'off';
  let size = Math.max(0, KEY_SIZES.findIndex((s) => s.id === localStorage.getItem('piano.keySize')));
  let practice: Practice;
  let view: View | null = null;
  let falling: Spacing | null = null;
  let summaryShown = false;
  /** Teclas pulsadas y el color con que se ven. */
  const held = new Map<number, string>();
  const flashes = new Map<number, { color: string; until: number; hit: boolean }>();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const lastMeasure = song.measures.length - 1;

  const canvas = h('canvas', { className: 'stage', role: 'img', ariaLabel: 'Notas que caen sobre el teclado' });
  const message = h('p', { className: 'message', ariaLive: 'polite' });
  const score = h('p', { className: 'muted' });
  const status = h('p', { className: 'status', role: 'status' });
  const summary = h('div', { className: 'summary', hidden: true });

  function restart() {
    practice = new Practice(song, HANDS[hand][0], loop);
    practice.speed = SPEEDS[speed];
    summaryShown = false;
    summary.hidden = true;
    showPause();
  }

  /** Cambia lo que se ve en un botón con icono y texto. */
  const relabel = (target: HTMLButtonElement, label: string, text: string) => {
    target.ariaLabel = target.title = label;
    target.querySelector('span')!.textContent = text;
  };

  const pauseButton = iconButton('pause', 'Pausa', () => {
    practice.paused = !practice.paused;
    showPause();
  });
  function showPause() {
    pauseButton.ariaLabel = pauseButton.title = practice.paused ? 'Seguir' : 'Pausa';
    pauseButton.ariaPressed = String(practice.paused);
    pauseButton.replaceChildren(icon(practice.paused ? 'play' : 'pause'));
  }

  const handButton = iconButton('hands', HANDS[hand][1], () => {
    hand = (hand + 1) % HANDS.length;
    relabel(handButton, HANDS[hand][1], HANDS[hand][2]);
    restart();
  }, HANDS[hand][2]);
  const speedText = () => `${SPEEDS[speed] * 100}%`;
  const speedButton = iconButton('speed', `Velocidad ${speedText()}`, () => {
    speed = (speed + 1) % SPEEDS.length;
    relabel(speedButton, `Velocidad ${speedText()}`, speedText());
    practice.speed = SPEEDS[speed];
  }, speedText());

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
  );
  const loopButton = iconButton('repeat', 'Repetir tramo', () => {
    if (loop) return setLoop(null);
    const current = song.measures.filter((start) => start <= practice.time).length - 1;
    const from = Math.max(0, current);
    setLoop({ from, to: Math.min(lastMeasure, from + 1) });
  }, 'Repetir');

  function setLoop(next: Loop | null) {
    loop = next;
    loopPanel.hidden = !loop;
    loopButton.ariaPressed = String(!!loop);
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
  loopButton.ariaPressed = 'false';

  const fullscreen = iconButton('fullscreen', 'Pantalla completa', () => {
    showSettings(false);
    if (document.fullscreenElement) void document.exitFullscreen();
    else void enterFullscreen();
  }, 'Pantalla completa');
  const restartButton = iconButton('restart', 'Reiniciar', () => {
    showSettings(false);
    restart();
  }, 'Reiniciar');
  const connectButton = iconButton('connect', 'Conectar piano', () => {
    showSettings(false);
    void connect();
  }, 'Conectar piano');

  const settings = h(
    'div',
    { className: 'panel settings', id: 'settings', hidden: true },
    sizeButton,
    namesButton,
    restartButton,
    fullscreen,
    connectButton,
  );
  const settingsButton = iconButton('settings', 'Ajustes', () => showSettings(settings.hidden === true));
  settingsButton.setAttribute('aria-controls', 'settings');
  function showSettings(open: boolean) {
    settings.hidden = !open;
    settingsButton.ariaExpanded = String(open);
  }
  showSettings(false);

  function press(midi: number) {
    const target = practice.pending().find((t) => t.midi === midi);
    const result = summaryShown ? 'ignored' : practice.press(midi);
    const colors = target && HAND_COLOR[target.hand];
    held.set(midi, result === 'wrong' ? COLOR.error : (colors?.shade ?? COLOR.muted));
    if (result === 'hit' || result === 'wrong') {
      const color = result === 'hit' ? colors!.color : COLOR.error;
      flashes.set(midi, { color, until: performance.now() + FLASH, hit: result === 'hit' });
    }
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
    press(midi);
  };
  canvas.onpointerup = canvas.onpointercancel = canvas.onpointerleave = (event) => {
    const midi = pointers.get(event.pointerId);
    if (midi !== undefined) held.delete(midi);
    pointers.delete(event.pointerId);
  };

  function showSummary() {
    summaryShown = true;
    showSettings(false);
    const results = practice.results();
    if (hand === 0) void saveScore(song.id, results.percent).catch(console.error);
    const line = (label: string, value: string) => h('p', {}, h('span', { textContent: label }), h('strong', { textContent: value }));
    const worst = results.hardest[0];
    summary.replaceChildren(
      h('h2', { textContent: 'Canción terminada' }),
      h('p', { className: 'big', textContent: `${results.percent}%` }),
      h('p', { className: 'muted', textContent: `notas acertadas a la primera, ${results.errors} errores` }),
      ...(results.right === null ? [] : [line('Mano derecha', `${results.right}%`)]),
      ...(results.left === null ? [] : [line('Mano izquierda', `${results.left}%`)]),
      ...(worst === undefined
        ? []
        : [
            line('Más difícil', results.hardest.map((m) => `compás ${m + 1}`).join(' y ')),
            button('Practicar ese tramo', () => setLoop({ from: worst, to: Math.min(lastMeasure, worst + 1) }), 'primary'),
          ]),
      button('Otra vez', restart),
      button('Mis canciones', back),
    );
    summary.hidden = false;
  }

  function updateText() {
    const pending = practice.pending();
    const list = pending.map((t) => `${noteName(t.midi).slice(0, -1)} (${HAND_COLOR[t.hand].name})`).join(' y ');
    const next = pending.length ? `${practice.waiting ? 'Esperando' : 'Sigue'}: ${list}` : '';
    const text = practice.paused ? 'En pausa' : next;
    if (message.textContent !== text) message.textContent = text;
    message.dataset.midi = practice.waiting ? pending.map((t) => t.midi).join(',') : '';
    const total = `${practice.hits} aciertos, ${practice.errors} errores`;
    if (score.textContent !== total) score.textContent = total;
  }

  function moveView(seconds: number) {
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

    const colors = new Map<number, string>();
    for (const target of practice.pending()) colors.set(target.midi, HAND_COLOR[target.hand].color);
    for (const [midi, color] of held) colors.set(midi, color);
    for (const [midi, flash] of flashes) {
      if (flash.until < now) flashes.delete(midi);
      else colors.set(midi, flash.color);
    }
    const lane = height - keyboardHeight();
    // Solo se recalcula al empezar otra práctica o al cambiar el alto del carril.
    if (falling?.practice !== practice || falling.height !== lane) falling = spacing(practice, lane);
    drawNotes(ctx, falling, view!, width, names);
    if (!calm.matches) {
      for (const [midi, flash] of flashes) {
        if (flash.hit) drawFlash(ctx, view!, width, lane, midi, Math.min(1, (flash.until - now) / FLASH));
      }
    }
    drawKeyboard(ctx, view!, width, lane, height - lane, colors, names);
  }

  let frame = 0;
  let last = performance.now();
  function tick(now: number) {
    const seconds = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    practice.advance(seconds);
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
          pauseButton,
          handButton,
          speedButton,
          loopButton,
          settingsButton,
        ),
        loopPanel,
        settings,
      ),
      h('p', { className: 'rotate', textContent: 'Gira el celular para ver las teclas más grandes.' }),
      skipped > 0 && h('p', { className: 'muted', textContent: `${skipped} notas quedan fuera del teclado y no se piden.` }),
      canvas,
      h('footer', {}, message, status, score),
      summary,
    ),
  );
  restart();
  frame = requestAnimationFrame(tick);

  const stopNotes = onNote((event) => {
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
    if (state.kind === 'empty') held.clear();
  });
  const stopKeyboard = listenComputerKeyboard(press, (midi) => held.delete(midi));

  // Pantalla siempre encendida mientras se practica.
  let lock: WakeLockSentinel | null = null;
  let closed = false;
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
    cancelAnimationFrame(frame);
    stopNotes();
    stopState();
    stopKeyboard();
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
