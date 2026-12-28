const NAMES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

/** Las 61 teclas del CT-X800 con la transposición y la octava en cero. */
export const FIRST_KEY = 36;
export const LAST_KEY = 96;

/** Nombre en solfeo; el Do central (MIDI 60) es Do4. */
export function noteName(midi: number): string {
  return `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

export function isBlackKey(midi: number): boolean {
  return NAMES[midi % 12].endsWith('#');
}
