/** Chispas que saltan de la tecla acertada. */
import { keyBox, type View } from './layout';

/** Tope de chispas a la vez, para que no se trabe el celular. */
export const MAX_SPARKS = 80;
export const PER_HIT = 10;
/** Segundos que dura una chispa como mucho. */
export const LIFE = 0.6;
const GRAVITY = 420;

export interface Spark {
  midi: number;
  color: string;
  /** Píxeles desde el centro de la tecla: así siguen a la tecla si la vista se mueve. */
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  /** Segundos que le quedan. */
  left: number;
}

export class Sparks {
  private list: Spark[] = [];

  get all(): readonly Spark[] {
    return this.list;
  }

  get count(): number {
    return this.list.length;
  }

  burst(midi: number, color: string, random: () => number = Math.random): void {
    if (!keyBox(midi)) return;
    for (let i = 0; i < PER_HIT; i++) {
      this.list.push({
        midi,
        color,
        dx: 0,
        dy: 0,
        vx: (random() - 0.5) * 180,
        vy: -(90 + random() * 180),
        left: LIFE * (0.6 + random() * 0.4),
      });
    }
    // Si se pasa del tope, se van las más viejas.
    if (this.list.length > MAX_SPARKS) this.list.splice(0, this.list.length - MAX_SPARKS);
  }

  advance(seconds: number): void {
    for (const spark of this.list) {
      spark.left -= seconds;
      spark.dx += spark.vx * seconds;
      spark.dy += spark.vy * seconds;
      spark.vy += GRAVITY * seconds;
    }
    this.list = this.list.filter((spark) => spark.left > 0);
  }

  clear(): void {
    this.list = [];
  }

  /** `y`: altura de donde salen, el borde de arriba del teclado. */
  draw(ctx: CanvasRenderingContext2D, view: View, width: number, y: number): void {
    const unit = width / (view.right - view.left);
    for (const spark of this.list) {
      const box = keyBox(spark.midi)!;
      const x = (box.x + box.width / 2 - view.left) * unit + spark.dx;
      ctx.globalAlpha = Math.min(1, spark.left / (LIFE / 2));
      ctx.fillStyle = spark.color;
      ctx.fillRect(x - 2, y + spark.dy - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
  }
}
