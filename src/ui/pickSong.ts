import type { SongFile } from '../songs/parseMidi';
import { readSongFile, titleFromName } from '../songs/readSong';
import { h } from './dom';

export type Imported = (file: SongFile, title: string) => void;

export async function loadSong(blob: Blob, name: string, done: Imported): Promise<void> {
  const file = readSongFile(await blob.arrayBuffer());
  done(file, file.title || titleFromName(name) || 'Canción');
}

/** Selector de archivos. No filtra por tipo: Android suele ocultar los .mxl y algunos .mid. */
export function songPicker(done: Imported, fail: (message: string) => void): HTMLInputElement {
  const picker = h('input', { type: 'file', hidden: true });
  picker.onchange = async () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    try {
      await loadSong(file, file.name, done);
    } catch (cause) {
      console.error(cause);
      fail(`No pude leer "${file.name}". Sirven archivos .mid, .musicxml y .mxl.`);
    }
  };
  return picker;
}
