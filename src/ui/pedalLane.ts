/** Franja del pedal: arriba cuándo pisar y abajo lo que hizo tu pie. El ahora es la línea blanca. */
import type { PedalMove } from '../school/pedal';
import type { Span } from '../songs/model';
import { COLOR, font } from './theme';

/** Píxeles por segundo. */
const SPEED = 60;
/** Dónde queda el ahora, como parte del ancho. */
const NOW = 0.65;

export function drawPedalLane(canvas: HTMLCanvasElement, now: number, moves: PedalMove[], guide: Span[]): void {
  const ratio = window.devicePixelRatio || 1;
  const { clientWidth: width, clientHeight: height } = canvas;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const x = (at: number) => width * NOW + (at - now) * SPEED;
  const row = height / 2;
  const block = (from: number, to: number, y: number, color: string, gap = 0) => {
    ctx.fillStyle = color;
    ctx.fillRect(x(from), y + 6, Math.max(2, x(to) - x(from) - gap), row - 12);
  };

  // Con una rendija, para que se vea el cambio entre dos pisadas seguidas.
  for (const { from, to } of guide) block(from, to, 0, `${COLOR.gold}99`, 2);
  let since: number | null = null;
  for (const move of moves) {
    if (move.down) since ??= move.at;
    else if (since !== null) {
      block(since, move.at, row, COLOR.light);
      since = null;
    }
  }
  if (since !== null) block(since, now, row, COLOR.light);

  ctx.fillStyle = COLOR.white;
  ctx.fillRect(x(now), 0, 2, height);
  ctx.font = font(12, 600);
  ctx.textBaseline = 'middle';
  for (const [text, y] of [['Cuándo pisar', row / 2], ['Tu pie', row * 1.5]] as const) {
    ctx.fillStyle = COLOR.lane;
    ctx.fillRect(0, y - 9, ctx.measureText(text).width + 12, 18);
    ctx.fillStyle = COLOR.muted;
    ctx.fillText(text, 6, y);
  }
  ctx.textBaseline = 'alphabetic';
}
