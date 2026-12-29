/** Filtros de la lista de canciones. */
import type { Song } from './model';
import { difficulty, type Difficulty, type SongProgress } from './progress';

export type Filter = 'todas' | 'faciles' | 'medias' | 'dificiles' | 'nuevas';

export const FILTERS: [Filter, string][] = [
  ['todas', 'Todas'],
  ['faciles', 'Fáciles'],
  ['medias', 'Medias'],
  ['dificiles', 'Difíciles'],
  ['nuevas', 'Sin tocar'],
];

const LEVELS: Partial<Record<Filter, Difficulty>> = { faciles: 'fácil', medias: 'medio', dificiles: 'difícil' };

interface Filterable {
  song: Song;
  best: number | undefined;
  progress: SongProgress | undefined;
}

export function filterSongs<T extends Filterable>(entries: T[], filter: Filter): T[] {
  if (filter === 'todas') return entries;
  if (filter === 'nuevas') {
    return entries.filter((e) => e.best === undefined && !e.progress?.times && !e.progress?.lastPlayed);
  }
  return entries.filter((e) => difficulty(e.song) === LEVELS[filter]);
}
