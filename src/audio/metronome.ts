/** El metrónomo. Tiene su propio audio: suena aunque haya un piano de verdad conectado. */

/** Cada cuánto se mira el reloj (ms) y con cuánta ventaja se programan los golpes (s). */
const EVERY = 25;
const AHEAD = 0.1;
const LENGTH = 0.05;

export function createMetronome(makeContext: () => AudioContext = () => new AudioContext({ latencyHint: 'interactive' })) {
  let context: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let next = 0;
  let beat = 1;

  function click(at: number) {
    const tone = context!.createOscillator();
    const gain = context!.createGain();
    tone.frequency.value = 1500;
    gain.gain.setValueAtTime(0.5, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + LENGTH);
    tone.connect(gain);
    gain.connect(context!.destination);
    tone.start(at);
    tone.stop(at + LENGTH);
  }

  function schedule() {
    const now = context!.currentTime;
    if (next < now) next = now; // Tras una pausa no suelta de golpe los atrasados.
    while (next < now + AHEAD) {
      click(next);
      next += beat;
    }
  }

  function stop() {
    if (timer !== null) clearInterval(timer);
    timer = null;
  }

  return {
    get running() {
      return timer !== null;
    },
    /** Llamar desde un toque: Chrome solo deja sonar así. */
    start(bpm: number) {
      stop();
      context ??= makeContext();
      if (context.state !== 'running') context.resume()?.catch(() => {});
      beat = 60 / bpm;
      next = context.currentTime;
      schedule();
      timer = setInterval(schedule, EVERY);
    },
    stop,
    close() {
      stop();
      context?.close?.()?.catch(() => {});
      context = null;
    },
  };
}
