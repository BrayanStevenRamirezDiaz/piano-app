/** Un piano sencillo hecho con WebAudio, sin grabaciones. */
import { isOpen, type ConnectionState } from '../midi/connection';

/**
 * True si las teclas de la pantalla y del teclado de la PC deben sonar: solo sin piano de verdad.
 * Con 'empty' hay permiso MIDI pero ningún piano enchufado.
 */
export const echoes = (state: ConnectionState) => !isOpen(state) || state.kind === 'empty';

/** Armónicos del tono: el fundamental y unos pocos más suaves. */
const HARMONICS = [0, 1, 0.35, 0.12, 0.05, 0.02];
/** Volumen de una nota y subida (sin chasquido), en segundos. */
export const VOICE_PEAK = 0.22;
const ATTACK = 0.008;
/** La suma de todas las notas no pasa de aquí: así nunca se recorta la onda. */
const CEILING = 0.9;
/** Ninguna nota dura más que esto, aunque se pierda el aviso de soltar la tecla. */
const LONGEST = 8;

interface Voice {
  oscillator: OscillatorNode;
  gain: GainNode;
}

export function createSound(makeContext: () => AudioContext = () => new AudioContext()) {
  let context: AudioContext | null = null;
  let output: GainNode;
  let wave: PeriodicWave;
  const voices = new Set<Voice>();
  /** Teclas que se mantienen pulsadas. */
  const held = new Map<number, Voice>();

  /** Chrome solo deja sonar después de un toque o una tecla: llámalo desde uno. */
  function unlock(): AudioContext {
    if (!context) {
      context = makeContext();
      output = context.createGain();
      output.gain.value = 1;
      output.connect(context.destination);
      wave = context.createPeriodicWave(new Float32Array(HARMONICS.length), new Float32Array(HARMONICS));
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  /** Con muchas notas baja el volumen general. Un compresor distorsionaba los acordes. */
  function balance() {
    const level = Math.min(1, CEILING / (VOICE_PEAK * Math.max(1, voices.size)));
    output.gain.setTargetAtTime(level, context!.currentTime, 0.004);
  }

  function start(midi: number, seconds: number): Voice {
    const audio = unlock();
    const now = audio.currentTime;
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(VOICE_PEAK, now + ATTACK);
    // Como en un piano, los graves duran más que los agudos.
    gain.gain.setTargetAtTime(0, now + ATTACK, 0.9 * 2 ** ((48 - midi) / 48));
    gain.connect(output);
    // El brillo del golpe se apaga pronto y queda un tono más redondo.
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0;
    filter.frequency.setValueAtTime(Math.min(10000, frequency * 8), now);
    filter.frequency.setTargetAtTime(Math.min(10000, frequency * 2.5), now, 0.25);
    filter.connect(gain);
    const oscillator = audio.createOscillator();
    oscillator.setPeriodicWave(wave);
    oscillator.frequency.value = frequency;
    oscillator.connect(filter);
    const voice = { oscillator, gain };
    voices.add(voice);
    oscillator.onended = () => {
      voices.delete(voice);
      gain.disconnect();
      balance();
    };
    balance();
    oscillator.start(now);
    oscillator.stop(now + seconds);
    return voice;
  }

  /** Apaga una nota con una caída corta, para que no chasquee. */
  function fade({ oscillator, gain }: Voice, tau: number) {
    const now = context!.currentTime;
    if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(now);
    else gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, tau);
    oscillator.stop(now + tau * 8);
  }

  function release(midi: number) {
    const voice = held.get(midi);
    if (voice) fade(voice, 0.09);
    held.delete(midi);
  }

  return {
    unlock: () => void unlock(),
    /** Segundos que tarda en oírse lo que se manda a sonar (más con audífonos Bluetooth). */
    latency: () => (context ? Math.min(0.3, context.outputLatency || context.baseLatency || 0) : 0),
    /** Una nota de duración conocida, para escuchar la canción. */
    play(midi: number, seconds: number) {
      const length = Math.min(LONGEST, Math.max(0.1, seconds));
      const { gain } = start(midi, length + 0.4);
      gain.gain.setTargetAtTime(0, context!.currentTime + length, 0.05);
    },
    /** Una tecla que se pulsa; suena hasta `release`. */
    press(midi: number) {
      release(midi);
      held.set(midi, start(midi, LONGEST));
    },
    release,
    stopAll() {
      voices.forEach((voice) => fade(voice, 0.02));
      voices.clear();
      held.clear();
      if (context) balance();
    },
  };
}

/** El sonido de la app. */
export const sound = createSound();
