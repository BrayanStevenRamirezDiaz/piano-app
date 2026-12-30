/** Lo que una pantalla de la Escuela suma a la racha, la meta y el nivel, igual que las canciones. */
import { Combo } from '../practice/combo';
import { addPlayed } from '../songs/level';
import { newAwards, syncAwards } from '../songs/medals';
import { ActiveTime, addPracticeTime, dayKey, readGoal } from '../songs/progress';
import type { StepId } from './routine';
import { saveStepTime } from './store';

/** Segundos de práctica que se juntan antes de guardarlos. */
const SAVE_EVERY = 5;
/** Aviso de que hay tiempo nuevo guardado, para la barra de la rutina. */
export const SAVED_EVENT = 'escuela-tiempo';

export function createTally(step: StepId) {
  const goal = readGoal();
  const clock = new ActiveTime();
  const combo = new Combo();
  /** Aciertos que todavía no se han sumado a los guardados. */
  let notes = 0;

  const read = () => syncAwards(goal).catch((cause) => void console.error(cause));
  /** Nivel y medallas que ya había, para anunciar solo lo nuevo. */
  let known = read();

  /** Guarda lo que falta. Se puede llamar las veces que sea. */
  function save(): Promise<unknown> {
    const saving: Promise<unknown>[] = [];
    const now = new Date();
    const seconds = clock.take();
    if (seconds) {
      saving.push(
        addPracticeTime(seconds, now, goal).catch((cause) => {
          clock.giveBack(seconds);
          console.error(cause);
        }),
        saveStepTime(dayKey(now), step, seconds).catch(console.error),
      );
    }
    const hits = notes;
    notes = 0;
    if (hits) {
      saving.push(
        addPlayed(hits, combo.best).catch((cause) => {
          notes += hits;
          console.error(cause);
        }),
      );
    }
    const done = Promise.all(saving);
    if (saving.length && typeof document !== 'undefined') void done.then(() => document.dispatchEvent(new Event(SAVED_EVENT)));
    return done;
  }

  return {
    /** Se pulsó una tecla o el pedal: el tiempo está corriendo. `now` en segundos. */
    press: (now: number) => clock.press(now),
    answer(result: 'hit' | 'wrong') {
      combo.add(result);
      if (result === 'hit') notes++;
    },
    /** `active`: solo mientras de verdad se está haciendo un ejercicio. */
    tick(seconds: number, now: number, active: boolean) {
      clock.tick(seconds, now, active);
      if (clock.pending >= SAVE_EVERY) void save();
    },
    save,
    /** Al terminar: lo ganado desde la última vez. `writes`: lo que se está guardando y también cuenta. */
    won(...writes: Promise<unknown>[]) {
      const before = known;
      const after = Promise.all([before, save(), ...writes]).then(read);
      known = Promise.all([before, after]).then(([old, now]) => now ?? old);
      return Promise.all([before, after]).then(([old, now]) => (old && now ? newAwards(old, now) : undefined));
    },
    /** Al salir a medias: lo practicado se guarda y se revisan las medallas. */
    leave() {
      void save().then(read);
    },
  };
}
