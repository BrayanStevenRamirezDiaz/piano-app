import { connect, isOpen, onNote, onState } from '../../midi/connection';
import { noteName } from '../../midi/notes';
import { listenComputerKeyboard } from '../../midi/simulated';
import { Practice, type HandChoice, type Loop } from '../../practice/engine';
import { saveScore } from '../../songs/library';
import { onKeyboard, type Song } from '../../songs/model';
import { button, h } from '../dom';
import { drawNotes } from '../fallingNotes';
import { drawKeyboard } from '../keyboard';
import { KEY_SIZES, keyAt, viewFor, WHITE_KEYS, type View } from '../layout';
import { spacing, type Spacing } from '../spacing';
import { HAND_COLOR } from '../theme';

const HANDS: [HandChoice, string][] = [
  ['both', 'Ambas manos'],
  ['right', 'Solo derecha'],
  ['left', 'Solo izquierda'],
];
const SPEEDS = [0.25, 0.5, 0.75, 1];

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
  const held = new Set<number>();
  const flashes = new Map<number, { color: string; until: number }>();
  const lastMeasure = song.measures.length - 1;

  const canvas = h('canvas', { className: 'stage', role: 'img', ariaLabel: 'Notas que caen sobre el teclado' });
  const message = h('p', { className: 'message', ariaLive: 'polite' });
  const score = h('p', { className: 'muted' });
  const status = h('span', { className: 'status' });
  const summary = h('div', { className: 'summary', hidden: true });

  function restart() {
    practice = new Practice(song, HANDS[hand][0], loop);
    practice.speed = SPEEDS[speed];
    summaryShown = false;
    summary.hidden = true;
  }

  const handButton = button(HANDS[hand][1], () => {
    hand = (hand + 1) % HANDS.length;
    handButton.textContent = HANDS[hand][1];
    restart();
  });
  const speedLabel = () => `Velocidad ${SPEEDS[speed] * 100}%`;
  const speedButton = button(speedLabel(), () => {
    speed = (speed + 1) % SPEEDS.length;
    speedButton.textContent = speedLabel();
    practice.speed = SPEEDS[speed];
  });

  const sizeLabel = () => `Teclas ${KEY_SIZES[size].label}`;
  const sizeButton = button(sizeLabel(), () => {
    size = (size + 1) % KEY_SIZES.length;
    sizeButton.textContent = sizeLabel();
    localStorage.setItem('piano.keySize', KEY_SIZES[size].id);
    view = null; // Salta al nuevo acercamiento sin animarlo.
  });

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
    { className: 'loop', hidden: true },
    button('−', move('from', -1)), fromLabel, button('+', move('from', 1)),
    button('−', move('to', -1)), toLabel, button('+', move('to', 1)),
  );
  const loopButton = button('Repetir tramo', () => {
    if (loop) return setLoop(null);
    const current = song.measures.filter((start) => start <= practice.time).length - 1;
    const from = Math.max(0, current);
    setLoop({ from, to: Math.min(lastMeasure, from + 1) });
  });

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

  const namesButton = button('Do Re Mi', () => {
    names = !names;
    namesButton.ariaPressed = String(names);
    localStorage.setItem('piano.names', names ? 'on' : 'off');
  });
  namesButton.ariaPressed = String(names);
  loopButton.ariaPressed = 'false';

  const fullscreen = button('⛶', () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void enterFullscreen();
  });
  fullscreen.ariaLabel = 'Pantalla completa';
  const restartButton = button('↺', restart);
  restartButton.ariaLabel = 'Reiniciar';
  const connectButton = button('Conectar', () => void connect());

  function press(midi: number) {
    if (summaryShown) return;
    const result = practice.press(midi);
    if (result === 'hit' || result === 'wrong') {
      flashes.set(midi, { color: result === 'hit' ? '#97c459' : '#e24b4a', until: performance.now() + 260 });
    }
  }
  const pressHeld = (midi: number) => {
    held.add(midi);
    press(midi);
  };

  // Tocar las teclas dibujadas hace de piano simulado.
  const pointers = new Map<number, number>();
  const keyboardHeight = () => Math.min(KEY_SIZES[size].max, canvas.clientHeight * KEY_SIZES[size].share);
  canvas.onpointerdown = (event) => {
    const box = canvas.getBoundingClientRect();
    const top = box.height - keyboardHeight();
    const y = event.clientY - box.top;
    if (!view || y < top) return;
    const x = view.left + ((event.clientX - box.left) / box.width) * (view.right - view.left);
    const midi = keyAt(x, (y - top) / keyboardHeight());
    if (midi === null) return;
    pointers.set(event.pointerId, midi);
    pressHeld(midi);
  };
  canvas.onpointerup = canvas.onpointercancel = canvas.onpointerleave = (event) => {
    const midi = pointers.get(event.pointerId);
    if (midi !== undefined) held.delete(midi);
    pointers.delete(event.pointerId);
  };

  function showSummary() {
    summaryShown = true;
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
    const text = pending.length ? `${practice.waiting ? 'Esperando' : 'Sigue'}: ${list}` : '';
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
    for (const target of practice.pending()) colors.set(target.midi, HAND_COLOR[target.hand].light);
    for (const midi of held) colors.set(midi, '#ef9f27');
    for (const [midi, flash] of flashes) {
      if (flash.until < now) flashes.delete(midi);
      else colors.set(midi, flash.color);
    }
    const lane = height - keyboardHeight();
    // Solo se recalcula al empezar otra práctica o al cambiar el alto del carril.
    if (falling?.practice !== practice || falling.height !== lane) falling = spacing(practice, lane);
    drawNotes(ctx, falling, view!, width, names);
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
        'header',
        {},
        button('←', back),
        h('strong', { textContent: song.title }),
        status,
        connectButton,
        handButton,
        speedButton,
        loopButton,
        namesButton,
        sizeButton,
        restartButton,
        fullscreen,
      ),
      loopPanel,
      h('p', { className: 'rotate', textContent: 'Gira el celular para ver las teclas más grandes.' }),
      skipped > 0 && h('p', { className: 'muted', textContent: `${skipped} notas quedan fuera del teclado y no se piden.` }),
      canvas,
      h('footer', {}, message, score),
      summary,
    ),
  );
  restart();
  frame = requestAnimationFrame(tick);

  const stopNotes = onNote((event) => {
    if (event.type === 'on') pressHeld(event.midi);
    else held.delete(event.midi);
  });
  const stopState = onState((state) => {
    // Aquí hay poco sitio: con el piano conectado basta una palabra.
    status.textContent = state.kind === 'connected' ? '● Conectado' : state.kind === 'idle' ? 'Sin piano' : state.text;
    status.title = state.text;
    status.className = `status ${state.kind}`;
    connectButton.hidden = isOpen(state);
    if (state.kind === 'empty') held.clear();
  });
  const stopKeyboard = listenComputerKeyboard(pressHeld, (midi) => held.delete(midi));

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
