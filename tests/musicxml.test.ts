// @vitest-environment happy-dom
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readMusicXml } from '../src/songs/parseMusicXml';
import { readSongFile } from '../src/songs/readSong';
import { matches, searchLinks } from '../src/songs/search';

const note = (step: string, octave: number, duration: number, extra = '') =>
  `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration>${extra}</note>`;

/** Partitura de una parte; cada elemento es el contenido de un compás. */
const score = (measures: string[], head = '') => `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise>${head}
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">${measures
    .map((body, i) => `<measure number="${i + 1}">${i === 0 ? '<attributes><divisions>2</divisions></attributes>' : ''}${body}</measure>`)
    .join('')}</part>
</score-partwise>`;

const pitches = (xml: string) => readMusicXml(xml).tracks[0].notes.map((n) => n.midi);

describe('lectura de MusicXML', () => {
  it('toma las manos de los dos pentagramas y respeta acordes y backup', () => {
    const song = readMusicXml(
      score([
        note('E', 4, 2, '<staff>1</staff>') +
          note('G', 4, 2, '<staff>1</staff>').replace('<note>', '<note><chord/>') +
          '<backup><duration>2</duration></backup>' +
          note('C', 3, 2, '<staff>2</staff>'),
      ]),
    );
    expect(song.uses).toEqual(['right', 'left']);
    expect(song.tracks.map((t) => t.notes.map((n) => [n.midi, n.start]))).toEqual([
      [[64, 0], [67, 0]],
      [[48, 0]],
    ]);
  });

  it('usa el tempo indicado y une las notas ligadas', () => {
    const song = readMusicXml(
      score(
        [
          '<sound tempo="60"/>' + note('C', 4, 4, '<tie type="start"/>'),
          note('C', 4, 2, '<tie type="stop"/>') + note('D', 4, 2),
        ],
        '<work><work-title>Prueba</work-title></work>',
      ),
    );
    expect(song.title).toBe('Prueba');
    expect(song.tracks[0].notes.map((n) => [n.midi, n.start, n.duration])).toEqual([
      [60, 0, 3],
      [62, 3, 1],
    ]);
    expect(song.measures).toEqual([0, 2]);
  });

  it('despliega las repeticiones con casillas de 1.ª y 2.ª vez', () => {
    const forward = '<barline location="left"><repeat direction="forward"/></barline>';
    const first =
      '<barline location="left"><ending number="1" type="start"/></barline>' +
      note('D', 4, 2) +
      '<barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>';
    const second =
      '<barline location="left"><ending number="2" type="start"/></barline>' +
      note('E', 4, 2) +
      '<barline location="right"><ending number="2" type="discontinue"/></barline>';
    expect(pitches(score([forward + note('C', 4, 2), first, second, note('F', 4, 2)]))).toEqual([60, 62, 60, 64, 65]);
  });

  it('salta las notas de adorno y los silencios cuentan como tiempo', () => {
    const rest = '<note><rest/><duration>2</duration></note>';
    const grace = '<note><grace/><pitch><step>B</step><octave>3</octave></pitch></note>';
    const song = readMusicXml(score([rest + grace + note('C', 4, 2)]));
    expect(song.tracks[0].notes).toEqual([{ midi: 60, start: 0.5, duration: 0.5 }]);
  });

  it('reconoce el formato por el contenido, también comprimido', () => {
    const xml = score([note('C', 4, 2)]);
    const mxl = zipSync({
      'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="partitura.xml"/></rootfiles></container>'),
      'partitura.xml': strToU8(xml),
    });
    expect(readSongFile(mxl).tracks[0].notes[0].midi).toBe(60);
    expect(readSongFile(strToU8('\uFEFF' + xml)).tracks[0].notes[0].midi).toBe(60);
    expect(() => readSongFile(strToU8('%PDF-1.7'))).toThrow('No es un archivo');
  });
});

describe('búsqueda por nombre', () => {
  it('ignora tildes, mayúsculas y orden de las palabras', () => {
    expect(matches('Himno a la alegría', 'ALEGRIA himno')).toBe(true);
    expect(matches('Himno a la alegría', 'sadness')).toBe(false);
    expect(matches('Himno a la alegría', '  ')).toBe(false);
  });

  it('escribe la búsqueda de forma segura en los enlaces', () => {
    expect(searchLinks('a & b')[0].url).toBe('https://bitmidi.com/search?q=a%20%26%20b');
  });
});
