import { FIRST_KEY, isBlackKey, LAST_KEY, noteName } from '../midi/notes';
import { keyBox, type View } from './layout';
import type { Note } from '../songs/model';
import { LINE, type Bar, type Spacing } from './spacing';
import { COLOR, font, HAND_COLOR } from './theme';

/** Cuánto se ve cada barra: la de ahora entera, las que vienen más suaves y las tocadas muy tenues. */
const OPACITY = { ahora: 1, viene: 0.65, tocada: 0.2 };
/** Alto del resplandor sobre la línea de luz. */
const GLOW = 24;

let glowImage: HTMLCanvasElement | null = null;

/** El resplandor se prepara una sola vez y después solo se estira. */
function glow(): HTMLCanvasElement {
  if (glowImage) return glowImage;
  glowImage = document.createElement('canvas');
  glowImage.width = 4;
  glowImage.height = GLOW;
  const ctx = glowImage.getContext('2d')!;
  const fade = ctx.createLinearGradient(0, 0, 0, GLOW);
  fade.addColorStop(0, `${COLOR.light}00`);
  fade.addColorStop(1, `${COLOR.light}66`);
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 4, GLOW);
  return glowImage;
}

let skyImage: HTMLCanvasElement | null = null;
let skySize = '';

/** Cielo quieto y muy tenue. Se dibuja una vez por tamaño y después solo se copia. */
function sky(width: number, height: number): HTMLCanvasElement {
  const ratio = window.devicePixelRatio || 1;
  const size = `${width} ${height} ${ratio}`;
  if (skyImage && skySize === size) return skyImage;
  skySize = size;
  skyImage = document.createElement('canvas');
  skyImage.width = Math.max(1, Math.round(width * ratio));
  skyImage.height = Math.max(1, Math.round(height * ratio));
  const ctx = skyImage.getContext('2d', { alpha: false })!;
  ctx.scale(ratio, ratio);
  ctx.fillStyle = COLOR.lane;
  ctx.fillRect(0, 0, width, height);
  // Siempre las mismas estrellas.
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  ctx.fillStyle = COLOR.muted;
  for (let i = Math.round((width * height) / 2600); i > 0; i--) {
    ctx.globalAlpha = 0.1 + random() * 0.25;
    ctx.beginPath();
    ctx.arc(random() * width, random() * height, 0.4 + random() * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  return skyImage;
}

/** El número de dedo, en un círculo claro para que se lea sobre cualquier color. */
export function drawFinger(ctx: CanvasRenderingContext2D, finger: number, x: number, y: number): void {
  ctx.fillStyle = COLOR.white;
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLOR.lane;
  ctx.font = font(12, 600);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(finger), x, y + 0.5);
  ctx.textBaseline = 'alphabetic';
}

/** Destello sobre la tecla acertada. `strength` va de 1 a 0 mientras se apaga. */
export function drawFlash(
  ctx: CanvasRenderingContext2D,
  view: View,
  width: number,
  height: number,
  midi: number,
  strength: number,
): void {
  const unit = width / (view.right - view.left);
  const box = keyBox(midi);
  if (!box) return;
  ctx.globalAlpha = strength;
  ctx.drawImage(glow(), (box.x - view.left) * unit, height - LINE - GLOW * 2, box.width * unit, GLOW * 2);
  ctx.globalAlpha = 1;
}

export function drawNotes(
  ctx: CanvasRenderingContext2D,
  spacing: Spacing,
  view: View,
  width: number,
  names: boolean,
  fingers: Map<Note, number> | null,
): Bar[] {
  const unit = width / (view.right - view.left);
  const height = spacing.height;
  const bars = spacing.bars();

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  ctx.drawImage(sky(width, height), 0, 0, width, height);

  // Una guía tenue en cada Do, para ubicar las octavas.
  ctx.fillStyle = COLOR.panel;
  for (let midi = FIRST_KEY; midi <= LAST_KEY; midi += 12) {
    ctx.fillRect(Math.round((keyBox(midi)!.x - view.left) * unit), 0, 1, height);
  }

  ctx.font = font(12);
  ctx.textAlign = 'left';
  for (const line of spacing.measureLines()) {
    ctx.fillStyle = COLOR.panel;
    ctx.fillRect(0, line.y, width, 1);
    ctx.fillStyle = COLOR.muted;
    ctx.fillText(String(line.number), 4, line.y - 3);
  }
  ctx.drawImage(glow(), 0, height - LINE - GLOW, width, GLOW);

  ctx.font = font(12, 600);
  ctx.textAlign = 'center';
  for (const bar of bars) {
    const box = keyBox(bar.midi)!;
    const x = (box.x - view.left) * unit + 2;
    const w = box.width * unit - 4;
    const { color, shade, radius } = HAND_COLOR[bar.hand];
    const black = isBlackKey(bar.midi);
    ctx.globalAlpha = OPACITY[bar.state];
    ctx.fillStyle = bar.required ? (black ? shade : color) : COLOR.off;
    ctx.beginPath();
    ctx.roundRect(x, bar.y, w, bar.h, radius);
    ctx.fill();
    if (bar.state === 'ahora') {
      ctx.strokeStyle = COLOR.white;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x + 1, bar.y + 1, w - 2, bar.h - 2, Math.max(0, radius - 1));
      ctx.stroke();
    }
    if (names && w >= 16) {
      // El nombre no se atenúa junto con la barra que viene, para que se siga leyendo.
      if (bar.state === 'viene') ctx.globalAlpha = 1;
      // Sobre el tono oscuro y suave se lee mejor en claro; sobre lo demás, en oscuro.
      ctx.fillStyle = !bar.required || (black && bar.state !== 'ahora') ? COLOR.white : COLOR.lane;
      ctx.fillText(noteName(bar.midi).slice(0, -1), x + w / 2, bar.y + bar.h - 4);
    }
    // El número va encima del nombre, y solo si la barra es alta para los dos.
    const finger = bar.required ? fingers?.get(bar.note) : undefined;
    if (finger && w >= 16 && bar.h >= (names ? 36 : 20)) {
      ctx.globalAlpha = bar.state === 'tocada' ? OPACITY.tocada : 1;
      drawFinger(ctx, finger, x + w / 2, bar.y + bar.h - (names ? 26 : 10));
    }
  }
  ctx.restore();

  ctx.fillStyle = COLOR.light;
  ctx.fillRect(0, height - LINE, width, LINE);
  return bars;
}
