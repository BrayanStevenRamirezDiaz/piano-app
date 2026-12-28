import type { Hand } from '../songs/model';

export const HAND_COLOR: Record<Hand, { light: string; dark: string; text: string; name: string }> = {
  right: { light: '#5dcaa5', dark: '#1d9e75', text: '#04342c', name: 'derecha' },
  left: { light: '#f0997b', dark: '#d85a30', text: '#4a1b0c', name: 'izquierda' },
};
