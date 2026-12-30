import { describe, expect, it } from 'vitest';
import { createVoice, spokenName } from '../src/audio/voice';

function fake(langs: string[]) {
  const said: { text: string; lang: string }[] = [];
  let voices = langs.map((lang) => ({ lang }) as SpeechSynthesisVoice);
  let changed = () => {};
  const synth = {
    getVoices: () => voices,
    speak: (u: { text: string; voice: { lang: string } }) => said.push({ text: u.text, lang: u.voice.lang }),
    cancel() {},
    addEventListener: (_: string, f: () => void) => (changed = f),
    removeEventListener() {},
  };
  return {
    said,
    synth: synth as unknown as SpeechSynthesis,
    make: (text: string) => ({ text }) as SpeechSynthesisUtterance,
    arrive(more: string[]) {
      voices = more.map((lang) => ({ lang }) as SpeechSynthesisVoice);
      changed();
    },
  };
}

describe('voz que dice la nota', () => {
  it('dice el nombre en palabras', () => {
    expect([60, 62, 66, 70].map(spokenName)).toEqual(['Do', 'Re', 'Fa sostenido', 'La sostenido']);
  });

  it('usa una voz en español', () => {
    const f = fake(['en-US', 'es_ES']);
    const voice = createVoice(f.synth, f.make);
    expect(voice.say('Do')).toBe(true);
    expect(f.said).toEqual([{ text: 'Do', lang: 'es_ES' }]);
  });

  it('si no hay voz en español, o el navegador no habla, lo dice', () => {
    const f = fake(['en-US']);
    expect(createVoice(f.synth, f.make).say('Do')).toBe(false);
    expect(f.said).toEqual([]);
    expect(createVoice(undefined, f.make).say('Do')).toBe(false);
  });

  it('las voces del celular pueden llegar tarde', () => {
    const f = fake([]);
    const voice = createVoice(f.synth, f.make);
    let changes = 0;
    voice.onReady(() => changes++);
    expect(voice.ready()).toBe(false);
    f.arrive(['es-US']);
    expect(changes).toBe(1);
    expect(voice.ready()).toBe(true);
  });
});
