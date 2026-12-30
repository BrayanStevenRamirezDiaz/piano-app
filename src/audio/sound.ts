/** Un piano con grabaciones reales (ver public/piano/LICENCIA.txt), tocado con WebAudio. */
import { isOpen, type ConnectionState } from '../midi/connection';

/**
 * True si las teclas de la pantalla y del teclado de la PC deben sonar: solo sin piano de verdad.
 * Con 'empty' hay permiso MIDI pero ningún piano enchufado.
 */
export const echoes = (state: ConnectionState) => !isOpen(state) || state.kind === 'empty';

/** Hay una grabación cada tres semitonos, de Do2 (MIDI 36) a Do7 (MIDI 96). */
const LOWEST = 36;
const HIGHEST = 96;
const STEP = 3;
const nameOf = (midi: number) => ['C', 'Ds', 'Fs', 'A'][(midi % 12) / STEP] + (Math.floor(midi / 12) - 1);
export const RECORDINGS = Array.from({ length: (HIGHEST - LOWEST) / STEP + 1 }, (_, i) => nameOf(LOWEST + i * STEP));

/** La grabación más cercana a una tecla y a qué velocidad tocarla para afinarla. */
export function nearest(midi: number): { name: string; rate: number } {
  const sample = Math.min(HIGHEST, Math.max(LOWEST, LOWEST + Math.round((midi - LOWEST) / STEP) * STEP));
  return { name: nameOf(sample), rate: 2 ** ((midi - sample) / 12) };
}

/**
 * Volumen general, siempre el mismo. Medido sumando las grabaciones en 75 acordes de 10 notas tocadas a la vez:
 * el peor llega a 1,62 (una nota sola, a 0,39), así que con 0,6 queda en 0,97 y no se recorta.
 */
export const MASTER = 0.6;
/** Notas sonando a la vez. Al pasarse se apaga la más antigua. */
export const MAX_VOICES = 24;
/** Lo que tarda en apagarse una nota al soltarla, en segundos. */
export const RELEASE = 0.2;
/** Entrada mínima para que no chasquee: no se nota en el golpe de la tecla. */
const ATTACK = 0.002;
/** Apagado rápido al parar todo o al pasarse de notas. */
const CUT = 0.05;

interface Voice {
  source: AudioBufferSourceNode;
  /** Solo para apagarla antes de tiempo: vale 1 hasta entonces. */
  mute: GainNode;
  /** Segundo del audio en que empieza. */
  at: number;
  /** Segundo en que se suelta sola. */
  off: number;
  /** Segundo desde el que se manda a apagar antes de tiempo. */
  muted: number;
}

async function fetchRecording(name: string): Promise<ArrayBuffer> {
  const response = await fetch(`${import.meta.env.BASE_URL}piano/${name}.mp3`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.arrayBuffer();
}

export function createSound(
  makeContext: () => AudioContext = () => new AudioContext({ latencyHint: 'balanced' }),
  loadRecording: (name: string) => Promise<ArrayBuffer> = fetchRecording,
) {
  let context: AudioContext | null = null;
  let output: GainNode;
  const buffers = new Map<string, AudioBuffer>();
  const loading = new Map<string, Promise<void>>();
  const voices = new Set<Voice>();
  /** Teclas que se mantienen pulsadas. */
  const held = new Map<number, Voice>();
  /** Teclas ya soltadas que el pedal sigue sosteniendo. */
  const sustained = new Set<Voice>();
  let pedalDown = false;

  /** El audio se puede crear sin un toque: queda en pausa, pero ya sirve para preparar las grabaciones. */
  function open(): AudioContext {
    if (!context) {
      context = makeContext();
      output = context.createGain();
      output.gain.value = MASTER;
      output.connect(context.destination);
    }
    return context;
  }

  /** Chrome solo deja sonar después de un toque o una tecla: llámalo desde uno. */
  function unlock(): AudioContext {
    const audio = open();
    // Un OfflineAudioContext no se puede reanudar antes de empezar: se ignora.
    if (audio.state !== 'running') audio.resume()?.catch(() => {});
    return audio;
  }

  /** Trae una grabación. Si falla no dice nada: se vuelve a intentar la próxima vez. */
  function fetchOne(name: string): Promise<void> {
    if (buffers.has(name)) return Promise.resolve();
    let task = loading.get(name);
    if (!task) {
      task = loadRecording(name)
        .then((bytes) => open().decodeAudioData(bytes))
        .then((buffer) => void buffers.set(name, buffer))
        .catch(() => {})
        .finally(() => loading.delete(name));
      loading.set(name, task);
    }
    return task;
  }

  /** Apaga una nota antes de tiempo con una bajada corta, para que no chasquee. */
  function fade(voice: Voice, at: number, length: number) {
    // Ya se está apagando para entonces: volver a empezar la bajada daría un salto.
    if (at >= voice.muted) return;
    voice.muted = at;
    voice.mute.gain.cancelScheduledValues(0);
    voice.mute.gain.setValueAtTime(1, at);
    voice.mute.gain.linearRampToValueAtTime(0, at + length);
    // Si aún no había empezado, así ya no llega a sonar.
    voice.source.stop(at < voice.at ? at : Math.min(at + length, voice.off + RELEASE));
  }

  /** Deja sitio a una nota que empieza en `at`. */
  function makeRoom(at: number) {
    const sounding = [...voices].filter((v) => v.at <= at && at < Math.min(v.off, v.muted)).sort((a, b) => a.at - b.at);
    for (const voice of sounding.slice(0, Math.max(0, sounding.length - MAX_VOICES + 1))) fade(voice, at, CUT);
  }

  /** Hace sonar una tecla dentro de `delay` segundos. Sin `seconds`, hasta que se suelte. */
  function start(midi: number, delay: number, seconds?: number): Voice | undefined {
    const audio = unlock();
    const { name, rate } = nearest(midi);
    const buffer = buffers.get(name);
    if (!buffer) {
      void fetchOne(name);
      return;
    }
    const at = audio.currentTime + Math.max(0, delay);
    makeRoom(at);
    const natural = at + buffer.duration / rate;
    const off = Math.min(natural, seconds === undefined ? natural : at + seconds);

    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const envelope = audio.createGain();
    // En silencio desde ya: si no, la primera muestra puede salir a todo volumen antes de la entrada suave.
    envelope.gain.value = 0;
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(1, at + ATTACK);
    const mute = audio.createGain();
    source.connect(envelope);
    envelope.connect(mute);
    mute.connect(output);

    source.start(at);
    if (off < natural) {
      envelope.gain.setValueAtTime(1, off);
      envelope.gain.linearRampToValueAtTime(0, off + RELEASE);
    }
    source.stop(Math.min(natural, off + RELEASE));

    const voice = { source, mute, at, off, muted: Infinity };
    voices.add(voice);
    source.onended = () => {
      voices.delete(voice);
      sustained.delete(voice);
      mute.disconnect();
    };
    return voice;
  }

  function release(midi: number) {
    const voice = held.get(midi);
    if (voice && pedalDown) sustained.add(voice);
    else if (voice) fade(voice, context!.currentTime, RELEASE);
    held.delete(midi);
  }

  return {
    unlock: () => void unlock(),
    /** Prepara todas las grabaciones. Se puede llamar las veces que sea; nunca falla. */
    async load(): Promise<void> {
      try {
        open();
      } catch {
        return; // Un navegador sin audio: la app sigue, en silencio.
      }
      await Promise.all(RECORDINGS.map(fetchOne));
    },
    /** Cuántas grabaciones están listas. */
    loaded: () => buffers.size,
    /** El audio, si ya se creó: para el diagnóstico. */
    context: () => context,
    /** Segundos que tarda en oírse lo que se manda a sonar (más con audífonos Bluetooth). */
    latency: () => (context ? Math.min(0.5, context.outputLatency || context.baseLatency || 0) : 0),
    /** Una nota de duración conocida, para escuchar la canción. Empieza dentro de `delay` segundos. */
    play(midi: number, seconds: number, delay = 0) {
      start(midi, delay, Math.max(0.1, seconds));
    },
    /** Una tecla que se pulsa; suena hasta `release`. */
    press(midi: number) {
      release(midi);
      const voice = start(midi, 0);
      if (voice) held.set(midi, voice);
    },
    release,
    /** El pedal pisado sostiene las teclas que se sueltan; al subirlo se apagan. */
    pedal(down: boolean) {
      pedalDown = down;
      if (down) return;
      sustained.forEach((voice) => fade(voice, context!.currentTime, RELEASE));
      sustained.clear();
    },
    /** Apaga todo y suelta el pedal. */
    stopAll() {
      voices.forEach((voice) => fade(voice, context!.currentTime, CUT));
      held.clear();
      sustained.clear();
      pedalDown = false;
    },
  };
}

/** El sonido de la app. */
export const sound = createSound();
