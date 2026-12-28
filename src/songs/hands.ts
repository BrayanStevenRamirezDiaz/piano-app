import type { Hand, Note } from './model';

export type RawNote = Omit<Note, 'hand'>;
/** Qué hacer con una pista: una mano, repartirla entre las dos o no usarla. */
export type TrackUse = Hand | 'split' | 'none';

export interface TrackSummary {
  notes: RawNote[];
  isPiano: boolean;
}

export const MIDDLE_C = 60;

export function assignHands(notes: RawNote[], use: TrackUse, splitAt = MIDDLE_C): Note[] {
  if (use === 'none') return [];
  return notes.map((n) => ({ ...n, hand: use === 'split' ? (n.midi >= splitAt ? 'right' : 'left') : use }));
}

const averagePitch = (notes: RawNote[]) => notes.reduce((sum, n) => sum + n.midi, 0) / notes.length;

/**
 * Con una sola pista se divide en el Do central. Con varias se usan las dos principales
 * (primero las de piano): la más aguda es la mano derecha.
 */
export function defaultUses(tracks: TrackSummary[]): TrackUse[] {
  const uses: TrackUse[] = tracks.map(() => 'none');
  const ranked = tracks
    .map((track, index) => ({ ...track, index }))
    .filter((t) => t.notes.length > 0)
    .sort((a, b) => Number(b.isPiano) - Number(a.isPiano) || b.notes.length - a.notes.length);
  if (ranked.length === 1) uses[ranked[0].index] = 'split';
  if (ranked.length > 1) {
    const [a, b] = ranked;
    const aIsHigher = averagePitch(a.notes) >= averagePitch(b.notes);
    uses[a.index] = aIsHigher ? 'right' : 'left';
    uses[b.index] = aIsHigher ? 'left' : 'right';
  }
  return uses;
}
