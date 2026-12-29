/** Colores y letra del dibujo. Son los mismos que las variables de `style.css`: cambia los dos a la vez. */
import type { Hand } from '../songs/model';

export const COLOR = {
  lane: '#070b20',
  night: '#0b1030',
  panel: '#1a2255',
  muted: '#a9b4e8',
  /** Lo importante y lo ganado. */
  gold: '#ffe08a',
  /** La línea de luz. */
  light: '#bdf3ff',
  error: '#e5484d',
  /** Tecla blanca. */
  key: '#e9f2f8',
  /** Barra de una nota que no se pide. */
  off: '#3d4a80',
  white: '#ffffff',
};

/** Un color por constelación. Sin dorado: ese es para lo ganado. */
export const SONG_COLORS = ['#8fc4ff', '#ff9ecb', '#c3a6ff', '#ffa98a', '#7fe6da', '#c5e478'];

/** `shade`: tono para las teclas negras y las pulsadas. `radius`: la izquierda va con esquinas rectas. */
export const HAND_COLOR: Record<Hand, { color: string; shade: string; radius: number; name: string }> = {
  right: { color: '#3fd0ff', shade: '#1f9fd0', radius: 9, name: 'derecha' },
  left: { color: '#5fe3a1', shade: '#35b377', radius: 0, name: 'izquierda' },
};

export const font = (size: number, weight = 400) => `${weight} ${size}px 'Lexend Variable', system-ui, sans-serif`;
