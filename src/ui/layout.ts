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

/**
 * Tamaños de tecla que se pueden elegir. `minSpan`: teclas blancas como mínimo a lo ancho.
 * `ahead`: segundos de notas futuras que la vista intenta abarcar (menos = más acercamiento).
 * `share` y `max`: alto del teclado, como parte de la pantalla y en píxeles.
 */
export const KEY_SIZES = [
  { id: 'large', label: 'grandes', minSpan: 10, ahead: 2, share: 0.48, max: 200 },
  { id: 'medium', label: 'medianas', minSpan: 15, ahead: 4, share: 0.34, max: 130 },
  { id: 'small', label: 'pequeñas', minSpan: 22, ahead: 4, share: 0.26, max: 100 },
];

/** Tramo del teclado que muestra esas notas, con al menos `minSpan` teclas blancas. */
export function viewFor(midis: number[], minSpan = 15): View | null {
  const found = midis.map(keyBox).filter((b): b is KeyBox => !!b);
  if (found.length === 0) return null;
  let left = Math.floor(Math.min(...found.map((b) => b.x))) - 1;
  let right = Math.ceil(Math.max(...found.map((b) => b.x + b.width))) + 1;
  if (right - left < minSpan) {
    left -= Math.floor((minSpan - (right - left)) / 2);
    right = left + minSpan;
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
