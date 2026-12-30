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

describe('pedal de un MIDI', () => {
  /** `moves`: [segundo, valor de 0 a 1] del control 64, una lista por pista. */
  function withPedal(...tracks: [number, number][][]) {
    const midi = new Midi();
    midi.header.setTempo(120);
    midi.addTrack().addNote({ midi: 60, time: 0, duration: 4 });
    for (const [channel, moves] of tracks.entries()) {
      const track = midi.addTrack();
      track.channel = channel;
      // Sin una nota, la librería no sabe de qué canal es la pista.
      track.addNote({ midi: 48, time: 0, duration: 1 });
      for (const [time, value] of moves) track.addCC({ number: 64, value, time });
    }
    return readMidi(midi.toArray());
  }
  const spans = (file: ReturnType<typeof readMidi>) =>
    file.pedal?.map((p) => [Math.round(p.from * 10) / 10, Math.round(p.to * 10) / 10]);

  it('guarda cuándo está pisado, aunque venga en una pista sin notas', () => {
    const file = withPedal([[0.5, 1], [1, 0.8], [1.5, 0], [2, 1], [3, 0.2]]);
    expect(spans(file)).toEqual([[0.5, 1.5], [2, 3]]);
    expect(buildSong(file, { ...options, uses: ['split'] }).pedal).toBe(file.pedal);
  });

  it('un cambio en el mismo instante son dos pisadas, y la que no se suelta dura hasta el final', () => {
    expect(spans(withPedal([[0.5, 1], [1, 0], [1, 1]]))).toEqual([[0.5, 1], [1, 4]]);
  });

  it('une lo que se pisa a la vez en varios canales', () => {
    expect(spans(withPedal([[0.5, 1], [2, 0]], [[1, 1], [3, 0]]))).toEqual([[0.5, 3]]);
  });

  it('sin pedal, la canción queda como antes', () => {
    const file = withPedal([[1, 0]]);
    expect('pedal' in file).toBe(false);
    expect('pedal' in buildSong(file, { ...options, uses: ['split'] })).toBe(false);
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
