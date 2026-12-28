import { readMidi, type SongFile } from './parseMidi';
import { readCompressedMusicXml, readPlainMusicXml } from './parseMusicXml';

/**
 * Reconoce el formato por el contenido: al compartir desde otra app de Android,
 * el nombre no siempre conserva la extensión.
 */
export function readSongFile(data: ArrayBuffer | Uint8Array): SongFile {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const head = String.fromCharCode(...bytes.slice(0, 4));
  if (head === 'MThd') return readMidi(bytes);
  if (head.startsWith('PK')) return readCompressedMusicXml(bytes);
  // Texto XML, con o sin marca de orden de bytes.
  if (/^(\xEF\xBB\xBF|\xFF\xFE|\xFE\xFF)?\s*\0?</.test(head)) return readPlainMusicXml(bytes);
  throw new Error('No es un archivo MIDI ni una partitura MusicXML.');
}

export const titleFromName = (name: string) => name.replace(/\.(midi?|musicxml|mxl|xml)$/i, '');
