/** ¿Lo que se va a hacer borra una vuelta que iba a guardar puntaje? Solo entonces se pregunta antes. */
import type { Practice } from './engine';

export const wouldLoseScore = (practice: Practice) =>
  practice.savesScore && !practice.finished && practice.hits + practice.errors > 0;
