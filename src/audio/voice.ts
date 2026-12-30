/** La voz en español del celular, para decir el nombre de la nota. */
import { noteName } from '../midi/notes';

/** El nombre como se dice en voz alta, sin número de octava. */
export const spokenName = (midi: number) => noteName(midi).slice(0, -1).replace('#', ' sostenido');

export function createVoice(
  synth: SpeechSynthesis | undefined = globalThis.speechSynthesis,
  utterance: (text: string) => SpeechSynthesisUtterance = (text) => new SpeechSynthesisUtterance(text),
) {
  /** Android escribe 'es_ES' y los demás 'es-ES'. */
  const spanish = () => synth?.getVoices().find((voice) => /^es([-_]|$)/i.test(voice.lang));

  return {
    ready: () => !!spanish(),
    /** Las voces pueden tardar en cargar: avisa cuando cambian. Devuelve la función para dejar de oír. */
    onReady(listener: () => void): () => void {
      synth?.addEventListener('voiceschanged', listener);
      return () => synth?.removeEventListener('voiceschanged', listener);
    },
    /** False si no hay con qué decirlo. */
    say(text: string): boolean {
      const voice = spanish();
      if (!synth || !voice) return false;
      const speech = utterance(text);
      speech.voice = voice;
      speech.lang = voice.lang.replace('_', '-');
      synth.cancel();
      synth.speak(speech);
      return true;
    },
    stop: () => synth?.cancel(),
  };
}
