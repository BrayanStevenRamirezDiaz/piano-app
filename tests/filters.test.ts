import { describe, expect, it } from 'vitest';
import { DEMO } from '../src/songs/demo';
import { filterSongs } from '../src/songs/filters';
import type { Song } from '../src/songs/model';

const notes = (count: number, gap: number, jump: number) =>
  Array.from({ length: count }, (_, i) => ({ midi: 60 + (i % 2) * jump, start: i * gap, duration: 0.1, hand: 'right' as const }));
const song = (id: string, list: Song['notes']): Song => ({ id, title: id, notes: list, measures: [0] });
const hard = song('dificil', [
  ...notes(40, 0.15, 24),
  ...notes(40, 0.15, 24).map((n) => ({ ...n, midi: n.midi + 4 })),
]);
const entries = [
  { song: DEMO, best: 80, progress: undefined },
  { song: song('media', notes(96, 0.15, 2)), best: undefined, progress: { times: 1, clean: [], lastPlayed: 5 } },
  { song: hard, best: undefined, progress: undefined },
];
const ids = (filter: Parameters<typeof filterSongs>[1]) => filterSongs(entries, filter).map((e) => e.song.id);

describe('filtros de canciones', () => {
  it('Todas deja la lista igual', () => {
    expect(ids('todas')).toEqual(['demo', 'media', 'dificil']);
  });

  it('separa por dificultad', () => {
    expect(ids('faciles')).toEqual(['demo']);
    expect(ids('medias')).toEqual(['media']);
    expect(ids('dificiles')).toEqual(['dificil']);
  });

  it('Sin tocar son las que no tienen puntaje ni veces tocada', () => {
    expect(ids('nuevas')).toEqual(['dificil']);
  });

  it('sin canciones no falla', () => {
    expect(filterSongs([], 'faciles')).toEqual([]);
  });
});
