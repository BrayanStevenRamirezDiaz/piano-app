import { FIRST_KEY, isBlackKey, LAST_KEY, noteName } from '../midi/notes';
import { keyBox, type View } from './layout';

export function drawKeyboard(
  ctx: CanvasRenderingContext2D,
  view: View,
  width: number,
  top: number,
  height: number,
  colors: Map<number, string>,
  names: boolean,
): void {
  const unit = width / (view.right - view.left);
  ctx.font = '12px system-ui, sans-serif';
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
      ctx.fillStyle = color ?? (black ? '#2c2c2c' : '#fff');
      ctx.fillRect(x, top, w, h);
      ctx.strokeStyle = black ? '#000' : '#878787';
      ctx.strokeRect(x + 0.5, top + 0.5, w - 1, h - 1);
      if (names && !black) {
        ctx.fillStyle = '#444';
        // El Do lleva su octava para orientarse.
        ctx.fillText(midi % 12 === 0 ? noteName(midi) : noteName(midi).slice(0, -1), x + w / 2, top + h - 8);
      }
    }
  }
}
