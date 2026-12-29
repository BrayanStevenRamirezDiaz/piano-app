import { FIRST_KEY, isBlackKey, LAST_KEY, noteName } from '../midi/notes';
import { drawFinger } from './fallingNotes';
import { keyBox, type View } from './layout';
import { COLOR, font } from './theme';

export function drawKeyboard(
  ctx: CanvasRenderingContext2D,
  view: View,
  width: number,
  top: number,
  height: number,
  colors: Map<number, string>,
  names: boolean,
  /** Dedo sugerido para las teclas encendidas. */
  fingers: Map<number, number>,
): void {
  const unit = width / (view.right - view.left);
  ctx.textAlign = 'center';
  // Primero las blancas, para que las negras queden encima.
  for (const black of [false, true]) {
    for (let midi = FIRST_KEY; midi <= LAST_KEY; midi++) {
      if (isBlackKey(midi) !== black) continue;
      const box = keyBox(midi)!;
      const x = (box.x - view.left) * unit;
      const w = box.width * unit;
      if (x + w < 0 || x > width) continue;
      const h = black ? height * 0.62 : height;
      const color = colors.get(midi);
      ctx.fillStyle = color ?? (black ? COLOR.lane : COLOR.key);
      ctx.fillRect(x, top, w, h);
      ctx.strokeStyle = black ? COLOR.lane : COLOR.muted;
      ctx.strokeRect(x + 0.5, top + 0.5, w - 1, h - 1);
      if (names && !black) {
        ctx.fillStyle = COLOR.lane;
        // El Do lleva su octava para orientarse.
        ctx.font = font(12);
        ctx.fillText(midi % 12 === 0 ? noteName(midi) : noteName(midi).slice(0, -1), x + w / 2, top + h - 8);
      }
      const finger = fingers.get(midi);
      if (finger) drawFinger(ctx, finger, x + w / 2, top + h - (black ? 11 : names ? 30 : 14));
    }
  }
}
