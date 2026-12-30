/** Aciertos seguidos: crece con cada nota acertada y vuelve a cero al fallar. */
import type { PressResult } from './engine';

export class Combo {
  current = 0;
  /** La mejor racha desde el último `reset`. */
  best = 0;

  add(result: PressResult): void {
    if (result === 'wrong') this.current = 0;
    if (result === 'hit') this.best = Math.max(this.best, ++this.current);
  }

  reset(): void {
    this.current = this.best = 0;
  }
}
