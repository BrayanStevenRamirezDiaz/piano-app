/** Textos cortos sobre una canción. */
import type { Song } from '../songs/model';
import { difficulty } from '../songs/progress';

export const hasTwoHands = (song: Song) => new Set(song.notes.map((n) => n.hand)).size > 1;

export const songKind = (song: Song) =>
  `${difficulty(song).replace(/^./, (c) => c.toUpperCase())} · ${hasTwoHands(song) ? 'Dos manos' : 'Una mano'}`;
