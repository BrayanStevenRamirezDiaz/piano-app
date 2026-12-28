import { strFromU8, unzipSync } from 'fflate';
import type { TrackUse } from './hands';
import type { RawNote } from './hands';
import type { SongFile } from './parseMidi';

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const DEFAULT_BPM = 120;
/** Tope para que unas barras de repetición mal puestas no dejen la app colgada. */
const MAX_PLAYED = 4000;

/** Posiciones y duraciones en negras, contadas desde el inicio del compás. */
interface RawMeasure {
  notes: { midi: number; at: number; length: number; staff: number; tieStart: boolean; tieStop: boolean }[];
  tempos: { at: number; bpm: number }[];
  length: number;
  repeatStart: boolean;
  /** Veces que se toca el tramo que cierra aquí; 0 si no cierra ninguno. */
  repeatTimes: number;
  /** Casillas de 1.ª o 2.ª vez que cubren este compás. */
  ending: number[] | null;
}

interface RawPart {
  name: string;
  isPiano: boolean;
  measures: RawMeasure[];
}

const child = (el: Element | undefined, name: string) =>
  el && Array.from(el.children).find((c) => c.tagName === name);
const children = (el: Element | undefined, name: string) =>
  el ? Array.from(el.children).filter((c) => c.tagName === name) : [];
const text = (el: Element | undefined, ...path: string[]) =>
  path.reduce(child, el)?.textContent?.trim() ?? '';
const number = (value: string | null | undefined, fallback: number) => {
  const n = Number(value);
  return value && Number.isFinite(n) ? n : fallback;
};

function decode(bytes: Uint8Array): string {
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(encoding).decode(bytes);
}

const parseXml = (source: string) => new DOMParser().parseFromString(source, 'application/xml');

/** Saca la partitura de un .mxl, que es un ZIP. */
function unzipScore(bytes: Uint8Array): string {
  const files = unzipSync(bytes);
  const container = files['META-INF/container.xml'];
  const listed = container && parseXml(strFromU8(container)).getElementsByTagName('rootfile')[0]?.getAttribute('full-path');
  const path = listed || Object.keys(files).find((n) => !n.startsWith('META-INF/') && /\.(xml|musicxml)$/i.test(n));
  if (!path || !files[path]) throw new Error('El archivo comprimido no trae ninguna partitura.');
  return decode(files[path]);
}

function readPart(part: Element, name: string, isPiano: boolean): RawPart {
  let divisions = 1;
  let transpose = 0;
  let nominal = 4;
  let ending: number[] | null = null;

  const measures = children(part, 'measure').map((element): RawMeasure => {
    const measure: RawMeasure = { notes: [], tempos: [], length: 0, repeatStart: false, repeatTimes: 0, ending };
    let cursor = 0;
    let end = 0;
    let chordAt = 0;
    let closesEnding = false;

    const tempo = (sound: Element | undefined) => {
      const bpm = number(sound?.getAttribute('tempo'), 0);
      if (bpm > 0) measure.tempos.push({ at: cursor, bpm });
      return bpm > 0;
    };

    for (const el of Array.from(element.children)) {
      const length = number(text(el, 'duration'), 0) / divisions;
      if (el.tagName === 'attributes') {
        divisions = number(text(el, 'divisions'), divisions);
        const beats = number(text(el, 'time', 'beats'), 0);
        const unit = number(text(el, 'time', 'beat-type'), 0);
        if (beats && unit) nominal = (beats * 4) / unit;
        const shift = child(el, 'transpose');
        if (shift) transpose = number(text(shift, 'chromatic'), 0) + 12 * number(text(shift, 'octave-change'), 0);
      } else if (el.tagName === 'note') {
        // Las notas de adorno y las de referencia no se piden.
        if (child(el, 'grace') || child(el, 'cue')) continue;
        const chord = !!child(el, 'chord');
        const at = chord ? chordAt : cursor;
        if (!chord) {
          chordAt = cursor;
          cursor += length;
        }
        const pitch = child(el, 'pitch');
        if (pitch) {
          const midi =
            (number(text(pitch, 'octave'), 4) + 1) * 12 +
            (STEPS[text(pitch, 'step')] ?? 0) +
            Math.round(number(text(pitch, 'alter'), 0)) +
            transpose;
          const ties = children(el, 'tie').map((t) => t.getAttribute('type'));
          measure.notes.push({
            midi,
            at,
            length,
            staff: number(text(el, 'staff'), 1),
            tieStart: ties.includes('start'),
            tieStop: ties.includes('stop'),
          });
        }
      } else if (el.tagName === 'backup') cursor = Math.max(0, cursor - length);
      else if (el.tagName === 'forward') cursor += length;
      else if (el.tagName === 'sound') tempo(el);
      else if (el.tagName === 'direction') {
        if (tempo(child(el, 'sound'))) continue;
        // Sin indicación de sonido, se usa la marca de metrónomo escrita.
        const mark = child(child(el, 'direction-type'), 'metronome');
        const perMinute = number(text(mark, 'per-minute'), 0);
        const unit = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25 }[text(mark, 'beat-unit')];
        if (perMinute && unit) {
          measure.tempos.push({ at: cursor, bpm: perMinute * unit * (child(mark, 'beat-unit-dot') ? 1.5 : 1) });
        }
      } else if (el.tagName === 'barline') {
        const repeat = child(el, 'repeat');
        if (repeat?.getAttribute('direction') === 'forward') measure.repeatStart = true;
        if (repeat?.getAttribute('direction') === 'backward') measure.repeatTimes = number(repeat.getAttribute('times'), 2);
        const bracket = child(el, 'ending');
        if (bracket?.getAttribute('type') === 'start') {
          const passes = (bracket.getAttribute('number') ?? '1').split(/[,\s]+/).map(Number);
          ending = measure.ending = passes;
        } else if (bracket) closesEnding = true;
      }
      end = Math.max(end, cursor);
    }
    if (closesEnding) ending = null;
    measure.length = end || nominal;
    return measure;
  });

  return { name, isPiano, measures };
}

/** Orden en que se tocan los compases, con las repeticiones y casillas ya desplegadas. */
function playOrder(measures: Pick<RawMeasure, 'repeatStart' | 'repeatTimes' | 'ending'>[]): number[] {
  const order: number[] = [];
  let start = 0;
  let pass = 1;
  for (let i = 0; i < measures.length && order.length < MAX_PLAYED; ) {
    const m = measures[i];
    if (m.repeatStart && i !== start) [start, pass] = [i, 1];
    const skipped = m.ending !== null && !m.ending.includes(pass);
    if (!skipped) {
      order.push(i);
      if (m.repeatTimes && pass < m.repeatTimes) {
        pass++;
        i = start;
        continue;
      }
      // Fin del tramo repetido: por la barra en la última vuelta o por salir de la última casilla.
      if (m.repeatTimes || (m.ending && !measures[i + 1]?.ending)) [start, pass] = [i + 1, 1];
    }
    i++;
  }
  return order;
}

export function readMusicXml(source: string): SongFile {
  const doc = parseXml(source);
  const score = doc.documentElement;
  if (score?.tagName !== 'score-partwise') throw new Error('No es una partitura MusicXML que sepa leer.');

  const declared = children(child(score, 'part-list'), 'score-part');
  const parts = children(score, 'part').map((part, i) => {
    const info = declared.find((p) => p.getAttribute('id') === part.getAttribute('id'));
    const name = text(info, 'part-name') || `Parte ${i + 1}`;
    const program = number(text(info, 'midi-instrument', 'midi-program'), 0);
    return readPart(part, name, /piano|pian|keyboard|teclado/i.test(name) || (program >= 1 && program <= 8));
  });

  const count = Math.max(0, ...parts.map((p) => p.measures.length));
  const merged = Array.from({ length: count }, (_, i) => {
    const all = parts.map((p) => p.measures[i]).filter(Boolean);
    return {
      length: Math.max(...all.map((m) => m.length)),
      tempos: all.flatMap((m) => m.tempos),
      repeatStart: all.some((m) => m.repeatStart),
      repeatTimes: Math.max(...all.map((m) => m.repeatTimes)),
      ending: all.find((m) => m.ending)?.ending ?? null,
    };
  });
  const order = playOrder(merged);

  // Posición de cada compás tocado y cambios de tempo, todo en negras.
  const offsets: number[] = [];
  const tempos: { at: number; bpm: number }[] = [{ at: 0, bpm: DEFAULT_BPM }];
  let position = 0;
  for (const i of order) {
    offsets.push(position);
    for (const t of merged[i].tempos) tempos.push({ at: position + t.at, bpm: t.bpm });
    position += merged[i].length;
  }
  tempos.sort((a, b) => a.at - b.at);

  const seconds = (at: number) => {
    let total = 0;
    for (let i = 0; i < tempos.length && tempos[i].at < at; i++) {
      const until = Math.min(at, tempos[i + 1]?.at ?? at);
      total += ((until - tempos[i].at) * 60) / tempos[i].bpm;
    }
    return total;
  };

  const tracks: SongFile['tracks'] = [];
  const staves: { part: RawPart; staff: number; staffCount: number }[] = [];
  for (const part of parts) {
    const byStaff = new Map<number, { midi: number; at: number; length: number }[]>();
    const open = new Map<string, { at: number; length: number }>();
    order.forEach((i, played) => {
      for (const note of part.measures[i]?.notes ?? []) {
        const at = offsets[played] + note.at;
        const key = `${note.staff}:${note.midi}`;
        // Una nota ligada se toca una sola vez y dura la suma.
        const tied = note.tieStop ? open.get(key) : undefined;
        if (tied && Math.abs(tied.at + tied.length - at) < 0.01) {
          tied.length += note.length;
          if (!note.tieStart) open.delete(key);
          continue;
        }
        const added = { midi: note.midi, at, length: note.length };
        if (!byStaff.has(note.staff)) byStaff.set(note.staff, []);
        byStaff.get(note.staff)!.push(added);
        if (note.tieStart) open.set(key, added);
      }
    });
    for (const [staff, notes] of [...byStaff].sort((a, b) => a[0] - b[0])) {
      const raw: RawNote[] = notes
        .sort((a, b) => a.at - b.at)
        .map((n) => ({ midi: n.midi, start: seconds(n.at), duration: seconds(n.at + n.length) - seconds(n.at) }));
      const name = byStaff.size > 1 ? `${part.name}, pentagrama ${staff}` : part.name;
      tracks.push({ name, isPiano: part.isPiano, notes: raw });
      staves.push({ part, staff, staffCount: byStaff.size });
    }
  }
  if (tracks.length === 0) throw new Error('La partitura no tiene notas para piano.');

  // En una parte de piano, el pentagrama de arriba es la derecha y el de abajo la izquierda.
  const piano =
    staves.find((s) => s.staffCount > 1 && s.part.isPiano)?.part ?? staves.find((s) => s.staffCount > 1)?.part;
  const uses: TrackUse[] | undefined = piano
    ? staves.map((s) => (s.part !== piano ? 'none' : s.staff === 1 ? 'right' : s.staff === 2 ? 'left' : 'none'))
    : undefined;

  const title = text(child(score, 'work'), 'work-title') || text(score, 'movement-title') || undefined;
  return { tracks, measures: offsets.map(seconds), uses, title };
}

export const readCompressedMusicXml = (bytes: Uint8Array) => readMusicXml(unzipScore(bytes));
export const readPlainMusicXml = (bytes: Uint8Array) => readMusicXml(decode(bytes));
