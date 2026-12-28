import { FIRST_KEY, isBlackKey, LAST_KEY } from '../midi/notes';

/** Las posiciones se miden en anchos de tecla blanca desde la primera tecla. */
export interface KeyBox {
  x: number;
  width: number;
  black: boolean;
}

const boxes = new Map<number, KeyBox>();
let whites = 0;
for (let midi = FIRST_KEY; midi <= LAST_KEY; midi++) {
  const black = isBlackKey(midi);
  boxes.set(midi, black ? { x: whites - 0.3, width: 0.6, black } : { x: whites++, width: 1, black });
}

export const WHITE_KEYS = whites;
export const keyBox = (midi: number) => boxes.get(midi);

export interface View {
  left: number;
  right: number;
}

const MIN_SPAN = 15;

/** Tramo del teclado que muestra esas notas, con al menos dos octavas. */
export function viewFor(midis: number[]): View | null {
  const found = midis.map(keyBox).filter((b): b is KeyBox => !!b);
  if (found.length === 0) return null;
  let left = Math.floor(Math.min(...found.map((b) => b.x))) - 1;
  let right = Math.ceil(Math.max(...found.map((b) => b.x + b.width))) + 1;
  if (right - left < MIN_SPAN) {
    left -= Math.floor((MIN_SPAN - (right - left)) / 2);
    right = left + MIN_SPAN;
  }
  if (left < 0) [left, right] = [0, right - left];
  if (right > WHITE_KEYS) [left, right] = [Math.max(0, left - (right - WHITE_KEYS)), WHITE_KEYS];
  return { left, right };
}

/** Tecla bajo un punto. `depth` va de 0 (arriba del teclado) a 1 (abajo). */
export function keyAt(x: number, depth: number): number | null {
  const hit = (black: boolean) =>
    [...boxes].find(([, b]) => b.black === black && x >= b.x && x < b.x + b.width)?.[0];
  return (depth < 0.62 ? hit(true) : undefined) ?? hit(false) ?? null;
}
