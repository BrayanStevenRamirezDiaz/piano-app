/** Las canciones con todo lo guardado de cada una. */
import { DEMO } from './demo';
import { bestScore, listSongs } from './library';
import type { Song } from './model';
import { loadPhoto } from './photo';
import { loadProgress, type SongProgress } from './progress';

export interface Entry {
  song: Song;
  best: number | undefined;
  progress: SongProgress | undefined;
  photo: Blob | undefined;
}

export async function loadEntry(song: Song): Promise<Entry> {
  const [best, progress, photo] = await Promise.all([bestScore(song.id), loadProgress(song.id), loadPhoto(song.id)]);
  return { song, best, progress, photo };
}

/** La de ejemplo primero y luego las guardadas. */
export const loadEntries = async () => Promise.all([DEMO, ...(await listSongs())].map(loadEntry));

/** La última que se tocó. */
export const lastPlayedEntry = (entries: Entry[]) =>
  entries.filter((e) => e.progress?.lastPlayed).sort((a, b) => b.progress!.lastPlayed! - a.progress!.lastPlayed!)[0];
