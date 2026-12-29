import { del, get, keys, set } from 'idb-keyval';
import type { Song } from './model';

export async function listSongs(): Promise<Song[]> {
  const ids = (await keys()).filter((k): k is string => typeof k === 'string' && k.startsWith('song:'));
  const songs = await Promise.all(ids.map((id) => get<Song>(id)));
  return songs.filter((s): s is Song => !!s).sort((a, b) => a.title.localeCompare(b.title, 'es'));
}

export const saveSong = (song: Song) => set(`song:${song.id}`, song);

export async function deleteSong(id: string) {
  await del(`song:${id}`);
  await del(`best:${id}`);
  await del(`progress:${id}`);
  await del(`photo:${id}`);
}

/** Mejor porcentaje de notas acertadas a la primera, con las dos manos. */
export const bestScore = (id: string) => get<number>(`best:${id}`);

export async function saveScore(id: string, percent: number) {
  if (percent > ((await bestScore(id)) ?? -1)) await set(`best:${id}`, percent);
}
