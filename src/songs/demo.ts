import type { Hand, Note, Song } from './model';

const BEAT = 0.6;

/** Himno a la alegría (Beethoven, dominio público): 8 compases de 4/4. */
function build(): Song {
  const notes: Note[] = [];
  const add = (midi: number, beat: number, beats: number, hand: Hand) =>
    notes.push({ midi, start: beat * BEAT, duration: beats * BEAT * 0.95, hand });

  const melody: [number, number][] = [
    [64, 1], [64, 1], [65, 1], [67, 1], [67, 1], [65, 1], [64, 1], [62, 1],
    [60, 1], [60, 1], [62, 1], [64, 1], [64, 1.5], [62, 0.5], [62, 2],
    [64, 1], [64, 1], [65, 1], [67, 1], [67, 1], [65, 1], [64, 1], [62, 1],
    [60, 1], [60, 1], [62, 1], [64, 1], [62, 1.5], [60, 0.5], [60, 2],
  ];
  let beat = 0;
  for (const [midi, beats] of melody) {
    add(midi, beat, beats, 'right');
    beat += beats;
  }
  [48, 55, 48, 55, 48, 55, 48, 55, 48, 55, 48, 55, 48, 55, 55, 48].forEach((midi, i) => add(midi, i * 2, 2, 'left'));

  notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
  return { id: 'demo', title: 'Himno a la alegría', notes, measures: Array.from({ length: 8 }, (_, i) => i * 4 * BEAT) };
}

export const DEMO = build();
