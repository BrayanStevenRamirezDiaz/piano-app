import { isBlackKey, noteName } from '../midi/notes';
import type { Practice } from '../practice/engine';
import { keyBox, type View } from './layout';
import { HAND_COLOR } from './theme';

/** Segundos de canción visibles sobre la línea. */
const LOOKAHEAD = 3;

export function drawNotes(
  ctx: CanvasRenderingContext2D,
  practice: Practice,
  view: View,
  width: number,
  height: number,
  names: boolean,
): void {
  const unit = width / (view.right - view.left);
  const y = (time: number) => height - ((time - practice.time) * height) / LOOKAHEAD;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();

  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  practice.song.measures.forEach((start, i) => {
    const at = y(start);
    if (at < 0 || at > height) return;
    ctx.fillStyle = '#444';
    ctx.fillRect(0, at, width, 1);
    ctx.fillStyle = '#878787';
    ctx.fillText(String(i + 1), 4, at - 3);
  });

  ctx.textAlign = 'center';
  for (const note of practice.song.notes) {
    const box = keyBox(note.midi);
    const bottom = y(note.start);
    const top = y(note.start + note.duration);
    if (!box || bottom < 0 || top > height) continue;
    const x = (box.x - view.left) * unit + 2;
    const w = box.width * unit - 4;
    const color = HAND_COLOR[note.hand];
    const required = practice.required(note);
    ctx.fillStyle = required ? (isBlackKey(note.midi) ? color.dark : color.light) : '#5e5e5e';
    ctx.beginPath();
    ctx.roundRect(x, top, w, Math.max(bottom - top - 2, 6), 4);
    ctx.fill();
    if (names && w >= 16) {
      ctx.fillStyle = required ? color.text : '#d1d1d1';
      ctx.fillText(noteName(note.midi).slice(0, -1), x + w / 2, bottom - 6);
    }
  }
  ctx.restore();

  ctx.fillStyle = '#fac775';
  ctx.fillRect(0, height - 2, width, 2);
}
