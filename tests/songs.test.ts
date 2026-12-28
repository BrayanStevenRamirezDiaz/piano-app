import { Midi } from '@tonejs/midi';
import { describe, expect, it } from 'vitest';
import { defaultUses } from '../src/songs/hands';
import { bestOctaveShift } from '../src/songs/model';
import { buildSong, readMidi } from '../src/songs/parseMidi';
import { keyAt, viewFor, WHITE_KEYS } from '../src/ui/layout';

function file(tracks: number[][]) {
  const midi = new Midi();
  midi.header.setTempo(120);
  for (const pitches of tracks) {
    const track = midi.addTrack();
    pitches.forEach((pitch, i) => track.addNote({ midi: pitch, time: i * 0.5, duration: 0.4 }));
  }
  return midi.toArray();
}

const options = { id: 'x', title: 'x', splitAt: 60, octaveShift: 0 };

describe('lectura de MIDI', () => {
  it('reparte dos pistas por altura', () => {
    const parsed = readMidi(file([[40, 43], [72, 76]]));
    expect(defaultUses(parsed.tracks)).toEqual(['left', 'right']);
  });

  it('divide una sola pista en el Do central', () => {
    const parsed = readMidi(file([[59, 60]]));
    const song = buildSong(parsed, { ...options, uses: defaultUses(parsed.tracks) });
    expect(song.notes.map((n) => n.hand)).toEqual(['left', 'right']);
    expect(song.notes[1].start).toBeCloseTo(0.5);
  });

  it('calcula los compases de 4/4 a 120', () => {
    const parsed = readMidi(file([[60, 60, 60, 60, 60, 60, 60, 60, 60]]));
    expect(parsed.measures.map((s) => Math.round(s * 10) / 10)).toEqual([0, 2, 4]);
  });

  it('rechaza un archivo sin notas', () => {
    expect(() => readMidi(new Midi().toArray())).toThrow('no tiene notas');
  });

  it('propone subir octavas cuando la canción queda muy grave', () => {
    expect(bestOctaveShift([{ midi: 26 }, { midi: 30 }, { midi: 60 }])).toBe(1);
    expect(bestOctaveShift([{ midi: 60 }])).toBe(0);
  });
});

describe('teclado en pantalla', () => {
  it('muestra al menos dos octavas sin salirse', () => {
    expect(viewFor([60])!.right - viewFor([60])!.left).toBe(15);
    expect(viewFor([36])!.left).toBe(0);
    expect(viewFor([96])!.right).toBe(WHITE_KEYS);
    expect(viewFor([])).toBeNull();
    // Teclas grandes: menos teclas a lo ancho, sin dejar fuera ninguna nota.
    expect(viewFor([60], 10)!.right - viewFor([60], 10)!.left).toBe(10);
    expect(viewFor([48, 76], 10)!.right - viewFor([48, 76], 10)!.left).toBeGreaterThan(15);
  });

  it('distingue teclas blancas y negras al tocar', () => {
    expect(keyAt(0.5, 0.9)).toBe(36);
    expect(keyAt(1, 0.2)).toBe(37);
    expect(keyAt(1.1, 0.9)).toBe(38);
  });
});
