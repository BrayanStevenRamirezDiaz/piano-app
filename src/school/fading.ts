/** Teclas que se apagan: qué ayudas quedan según cómo salen las vueltas. Sin pantalla. */

export interface Fade {
  /** 0 con todas las ayudas; 3 de memoria. */
  level: number;
  /** Fallos de la vuelta en curso. */
  errors: number;
}

export const START_FADE: Fade = { level: 0, errors: 0 };
export const LAST_LEVEL = 3;
/** Con estos fallos la ayuda vuelve sin esperar al final: sin ver las notas, la vuelta puede no terminar. */
const STUCK = 3;

export const FADE_LABELS = ['Con todas las ayudas', 'Sin nombres', 'Sin nombres ni luces', 'De memoria'];

/** Una tecla equivocada. */
export function fadeWrong({ level, errors }: Fade): Fade {
  const count = errors + 1;
  return { errors: count, level: count === STUCK ? Math.max(0, level - 1) : level };
}

/** Terminó la vuelta: limpia quita una ayuda; con fallos vuelve una, si no volvió ya. */
export function fadeLap({ level, errors }: Fade): Fade {
  if (errors === 0) return { level: Math.min(LAST_LEVEL, level + 1), errors: 0 };
  return { level: errors < STUCK ? Math.max(0, level - 1) : level, errors: 0 };
}

/**
 * Lo que se ve en cada nivel. `screen`: se toca en el teclado dibujado (sin piano),
 * así que ese nunca se puede quitar.
 */
export const aids = (level: number, screen: boolean) => ({
  names: level < 1,
  lights: level < 2,
  notes: level < 3,
  keys: level < 3 || screen,
});
