/** Piano simulado con el teclado de la PC: A-S-D… son las blancas, W-E-T… las negras; Z y X cambian de octava. */
const OFFSETS: Record<string, number> = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8,
  KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16,
};

export function listenComputerKeyboard(onPress: (midi: number) => void, onRelease: (midi: number) => void): () => void {
  let base = 60;
  const held = new Map<string, number>();
  const down = (event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyZ') base = Math.max(36, base - 12);
    else if (event.code === 'KeyX') base = Math.min(84, base + 12);
    else if (event.code in OFFSETS) {
      const midi = base + OFFSETS[event.code];
      held.set(event.code, midi);
      onPress(midi);
    }
  };
  const up = (event: KeyboardEvent) => {
    const midi = held.get(event.code);
    if (midi === undefined) return;
    held.delete(event.code);
    onRelease(midi);
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}
