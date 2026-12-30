import { Midi } from '@tonejs/midi';
import type { TrackSummary, TrackUse } from './hands';
import { assignHands } from './hands';
import type { Song, Span } from './model';

export interface MidiTrack extends TrackSummary {
  name: string;
}

/** Canción leída de un archivo, antes de decidir qué mano toca cada pista. */
export interface SongFile {
  tracks: MidiTrack[];
  measures: number[];
  /** Manos que el propio archivo indica; si faltan, se deducen de la altura. */
  uses?: TrackUse[];
  title?: string;
  pedal?: Span[];
}

function measureStarts(midi: Midi): number[] {
  const { header } = midi;
  const changes = [...header.timeSignatures].sort((a, b) => a.ticks - b.ticks);
  const starts: number[] = [];
  for (let tick = 0; tick < midi.durationTicks || starts.length === 0; ) {
    starts.push(header.ticksToSeconds(tick));
    const [beats, unit] = changes.filter((c) => c.ticks <= tick).at(-1)?.timeSignature ?? [4, 4];
    tick += Math.max(1, Math.round((header.ppq * 4 * beats) / unit));
  }
  return starts;
}

/** Cuándo está pisado el pedal de sostener (control 64), juntando pistas y canales. */
function pedalSpans(midi: Midi): Span[] {
  const channels = new Map<number, { time: number; value: number }[]>();
  for (const track of midi.tracks) {
    const moves = track.controlChanges[64];
    if (moves) channels.set(track.channel, [...(channels.get(track.channel) ?? []), ...moves]);
  }
  const found: Span[] = [];
  for (const moves of channels.values()) {
    let since: number | null = null;
    for (const { time, value } of moves.sort((a, b) => a.time - b.time)) {
      if (value >= 0.5) since ??= time;
      else if (since !== null) {
        found.push({ from: since, to: time });
        since = null;
      }
    }
    // Si nunca se suelta, dura hasta el final.
    if (since !== null) found.push({ from: since, to: midi.duration });
  }
  const spans: Span[] = [];
  for (const span of found.filter((s) => s.to > s.from).sort((a, b) => a.from - b.from)) {
    const last = spans.at(-1);
    // Las que solo se tocan quedan separadas: ahí hay un cambio de pedal.
    if (last && span.from < last.to) last.to = Math.max(last.to, span.to);
    else spans.push({ ...span });
  }
  return spans;
}

export function readMidi(bytes: ArrayBuffer | Uint8Array): SongFile {
  const midi = new Midi(bytes);
  const tracks = midi.tracks
    // La percusión no se toca en el piano.
    .filter((track) => track.notes.length > 0 && !track.instrument.percussion)
    .map((track, i) => ({
      name: track.name.trim() || `Pista ${i + 1}`,
      isPiano: track.instrument.family === 'piano',
      notes: track.notes.map((n) => ({ midi: n.midi, start: n.time, duration: n.duration })),
    }));
  if (tracks.length === 0) throw new Error('El archivo no tiene notas para piano.');
  const pedal = pedalSpans(midi);
  return { tracks, measures: measureStarts(midi), ...(pedal.length ? { pedal } : {}) };
}

export function buildSong(
  file: SongFile,
  options: { id: string; title: string; uses: TrackUse[]; splitAt: number; octaveShift: number },
): Song {
  const notes = file.tracks
    .flatMap((track, i) => assignHands(track.notes, options.uses[i], options.splitAt))
    .map((n) => ({ ...n, midi: n.midi + options.octaveShift * 12 }))
    .sort((a, b) => a.start - b.start || a.midi - b.midi);
  const pedal = file.pedal ? { pedal: file.pedal } : {};
  return { id: options.id, title: options.title, notes, measures: file.measures, ...pedal };
}
