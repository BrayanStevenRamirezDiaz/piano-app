/** Un piano sencillo hecho con WebAudio, sin grabaciones. */
import { isOpen, type ConnectionState } from '../midi/connection';

/**
 * True si las teclas de la pantalla y del teclado de la PC deben sonar: solo sin piano de verdad.
 * Con 'empty' hay permiso MIDI pero ningún piano enchufado.
 */
export const echoes = (state: ConnectionState) => !isOpen(state) || state.kind === 'empty';

/** Armónicos del tono: el fundamental y unos pocos más suaves. */
const HARMONICS = [0, 1, 0.4, 0.2, 0.08, 0.04];
/** Volumen de una nota, subida (sin chasquido) y caída mientras se mantiene, en segundos. */
const PEAK = 0.25;
const ATTACK = 0.008;
const DECAY = 0.7;
/** Ninguna nota dura más que esto, aunque se pierda el aviso de soltar la tecla. */
const LONGEST = 8;

interface Voice {
  oscillator: OscillatorNode;
  gain: GainNode;
}

export function createSound(makeContext: () => AudioContext = () => new AudioContext()) {
  let context: AudioContext | null = null;
  let output: AudioNode;
  let wave: PeriodicWave;
  const voices = new Set<Voice>();
  /** Teclas que se mantienen pulsadas. */
  const held = new Map<number, Voice>();

  /** Chrome solo deja sonar después de un toque o una tecla: llámalo desde uno. */
  function unlock(): AudioContext {
    if (!context) {
      context = makeContext();
      // El compresor evita que los acordes saturen.
      const compressor = context.createDynamicsCompressor();
      compressor.connect(context.destination);
      const volume = context.createGain();
      volume.gain.value = 0.7;
      volume.connect(compressor);
      output = volume;
      wave = context.createPeriodicWave(new Float32Array(HARMONICS.length), new Float32Array(HARMONICS));
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  function start(midi: number, seconds: number): Voice {
    const audio = unlock();
    const now = audio.currentTime;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(PEAK, now + ATTACK);
    gain.gain.setTargetAtTime(0, now + ATTACK, DECAY);
    gain.connect(output);
    const oscillator = audio.createOscillator();
    oscillator.setPeriodicWave(wave);
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    oscillator.connect(gain);
    const voice = { oscillator, gain };
    voices.add(voice);
    oscillator.onended = () => {
      voices.delete(voice);
      gain.disconnect();
    };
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
    if (voice) fade(voice, 0.06);
    held.delete(midi);
  }

  return {
    unlock: () => void unlock(),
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
    },
  };
}

/** El sonido de la app. */
export const sound = createSound();
