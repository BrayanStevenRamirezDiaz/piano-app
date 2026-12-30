/**
 * Sugiere un dedo (1 = pulgar, 5 = meñique) para cada nota, buscando que la mano vaya cómoda.
 * Es cálculo puro y solo una sugerencia.
 */
import { isBlackKey } from '../midi/notes';
import { onKeyboard, type Hand, type Note } from '../songs/model';

/** Notas que empiezan con esta diferencia o menos forman un acorde, como en el motor. */
const CHORD_WINDOW = 0.04;

/** Semitonos que se abren sin esfuerzo entre cada par de dedos: REACH[menor][mayor]. */
const REACH = [
  [],
  [0, 0, 10, 12, 14, 15],
  [0, 0, 0, 5, 7, 10],
  [0, 0, 0, 0, 4, 7],
  [0, 0, 0, 0, 0, 5],
];
/** Lo que incomoda cada dedo por sí solo: el anular y el meñique son los más débiles. */
const WEAK = [0, 0, 0, 0, 0.1, 0.15];

/** Todas las formas de poner `count` dedos distintos en orden. */
function shapes(count: number, first = 1): number[][] {
  if (count === 0) return [[]];
  const out: number[][] = [];
  for (let f = first; f <= 6 - count; f++) {
    for (const rest of shapes(count - 1, f + 1)) out.push([f, ...rest]);
  }
  return out;
}
const SHAPES = [0, 1, 2, 3, 4, 5].map((count) => shapes(count));

interface Key {
  /** Altura "vista desde la mano": al crecer, se va del pulgar hacia el meñique. */
  x: number;
  black: boolean;
}

/** Abrir dos dedos en su orden natural `d` semitonos. */
function stretch(low: number, high: number, d: number): number {
  const ideal = (high - low) * 1.75;
  return Math.abs(d - ideal) * 0.4 + Math.max(0, Math.abs(d) - REACH[low][high]) * 3;
}

/** Pasar de la tecla `a`, tocada con el dedo `f`, a la tecla `b` con el dedo `g`. */
function move(a: Key, f: number, b: Key, g: number): number {
  const d = b.x - a.x;
  /** Lo que cuesta levantar la mano y saltar. */
  const hop = 3 + Math.abs(d) * 0.5;
  if (f === g) return d === 0 ? 0 : hop;
  if (d === 0) return 2;
  if (g > f === d > 0) return Math.min(hop, stretch(Math.min(f, g), Math.max(f, g), Math.abs(d)));
  // Cruce: lo cómodo es pasar el pulgar por debajo, o un dedo por encima del pulgar.
  const thumb = g === 1 ? b : f === 1 ? a : null;
  const other = g === 1 ? f : g;
  if (!thumb || other === 5) return hop + 1;
  const cost = 1.5 + Math.max(0, Math.abs(d) - 4) + (other === 4 ? 0.5 : 0) + (thumb.black ? 2 : 0);
  return Math.min(hop, cost);
}

/** Incomodidad de una forma de poner la mano sobre las teclas de un paso. */
function rest(keys: Key[], fingers: number[]): number {
  let cost = 0;
  keys.forEach((key, i) => {
    const finger = fingers[i];
    cost += WEAK[finger];
    if (key.black && (finger === 1 || finger === 5)) cost += finger === 1 ? 1.5 : 1;
    if (i) cost += stretch(fingers[i - 1], finger, key.x - keys[i - 1].x);
  });
  return cost;
}

/** Cambiar de un paso al siguiente: cada nota nueva viene del dedo que mejor le quede. */
function change(from: Key[], was: number[], to: Key[], now: number[]): number {
  let total = 0;
  for (let j = 0; j < to.length; j++) {
    let best = Infinity;
    for (let i = 0; i < from.length; i++) best = Math.min(best, move(from[i], was[i], to[j], now[j]));
    total += best;
  }
  return total / to.length;
}

/** Los dedos de una mano, por programación dinámica sobre sus pasos. */
function solve(notes: Note[], hand: Hand, result: Map<Note, number>): void {
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  const chords: Note[][] = [];
  for (const note of sorted) {
    const chord = chords.at(-1);
    if (chord && note.start - chord[0].start <= CHORD_WINDOW) chord.push(note);
    else chords.push([note]);
  }
  const side = hand === 'right' ? 1 : -1;
  const steps = chords
    .map((chord) => {
      const midis = [...new Set(chord.map((n) => n.midi))].sort((a, b) => (a - b) * side);
      return { chord, midis, keys: midis.map((m) => ({ x: m * side, black: isBlackKey(m) })) };
    })
    // Más de cinco teclas a la vez no caben en una mano: ese paso queda sin números.
    .filter((step) => step.midis.length <= 5);
  if (!steps.length) return;

  /** Para cada paso y forma, la forma anterior que sale más cómoda. */
  const back: number[][] = [];
  let costs: number[] = [];
  steps.forEach(({ keys }, i) => {
    const before = steps[i - 1];
    const from: number[] = [];
    costs = SHAPES[keys.length].map((shape) => {
      let best = before ? Infinity : 0;
      let origin = 0;
      if (before) {
        SHAPES[before.keys.length].forEach((was, k) => {
          const cost = costs[k] + change(before.keys, was, keys, shape);
          if (cost < best) [best, origin] = [cost, k];
        });
      }
      from.push(origin);
      return best + rest(keys, shape);
    });
    back.push(from);
  });

  let choice = costs.indexOf(Math.min(...costs));
  for (let i = steps.length - 1; i >= 0; i--) {
    const { chord, midis } = steps[i];
    const fingers = SHAPES[midis.length][choice];
    for (const note of chord) result.set(note, fingers[midis.indexOf(note.midi)]);
    choice = back[i][choice];
  }
}

export function fingering(notes: Note[]): Map<Note, number> {
  const result = new Map<Note, number>();
  for (const hand of ['right', 'left'] as const) {
    solve(notes.filter((n) => n.hand === hand && onKeyboard(n.midi)), hand, result);
  }
  for (const note of notes) if (note.finger) result.set(note, note.finger);
  return result;
}
