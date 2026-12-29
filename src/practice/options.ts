/** Lo que se elige antes de practicar: la mano y la velocidad. */
import type { HandChoice } from './engine';

export const HANDS: [HandChoice, string, string][] = [
  ['both', 'Ambas manos', 'Ambas'],
  ['right', 'Solo derecha', 'Derecha'],
  ['left', 'Solo izquierda', 'Izquierda'],
];
export const SPEEDS = [0.25, 0.5, 0.75, 1];

export interface PracticeChoice {
  hand: HandChoice;
  speed: number;
}

export const DEFAULT_CHOICE: PracticeChoice = { hand: 'both', speed: 0.75 };
