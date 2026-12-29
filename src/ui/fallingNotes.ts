import { isBlackKey, noteName } from '../midi/notes';
import { keyBox, type View } from './layout';
import { LINE, type Spacing } from './spacing';
import { HAND_COLOR } from './theme';

/** Cuánto se ve cada barra: la de ahora entera, las que vienen más suaves y las tocadas muy tenues. */
const OPACITY = { ahora: 1, viene: 0.65, tocada: 0.2 };

export function drawNotes(
  ctx: CanvasRenderingContext2D,
  spacing: Spacing,
  view: View,
  width: number,
  names: boolean,
): void {
  const unit = width / (view.right - view.left);
  const height = spacing.height;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();

  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  for (const line of spacing.measureLines()) {
    ctx.fillStyle = '#444';
    ctx.fillRect(0, line.y, width, 1);
    ctx.fillStyle = '#878787';
    ctx.fillText(String(line.number), 4, line.y - 3);
  }

  ctx.textAlign = 'center';
  for (const bar of spacing.bars()) {
    const box = keyBox(bar.midi)!;
    const x = (box.x - view.left) * unit + 2;
    const w = box.width * unit - 4;
    const color = HAND_COLOR[bar.hand];
    ctx.globalAlpha = OPACITY[bar.state];
    ctx.fillStyle = bar.required ? (isBlackKey(bar.midi) ? color.dark : color.light) : '#5e5e5e';
    ctx.beginPath();
    ctx.roundRect(x, bar.y, w, bar.h, 4);
    ctx.fill();
    if (bar.state === 'ahora') {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x + 1, bar.y + 1, w - 2, bar.h - 2, 3);
      ctx.stroke();
    }
    if (names && w >= 16) {
      // Sobre un color suave se lee mejor en blanco.
      ctx.fillStyle = !bar.required ? '#d1d1d1' : bar.state === 'ahora' ? color.text : '#fff';
      ctx.fillText(noteName(bar.midi).slice(0, -1), x + w / 2, bar.y + bar.h - 4);
    }
  }
  ctx.restore();

  ctx.fillStyle = '#fac775';
  ctx.fillRect(0, height - LINE, width, LINE);
}
