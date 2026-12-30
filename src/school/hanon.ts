/**
 * Hanon, "El pianista virtuoso", ejercicios 1 a 20, como datos.
 * Comparados con la edición Schirmer (dominio público): notas y dedos.
 *
 * Cómo se lee: `up` es el primer compás que sube y `down` el último compás que baja,
 * tal como se ven en la partitura. C D E F G A B son Do Re Mi Fa Sol La Si;
 * una coma baja la nota una octava (B, está bajo el primer Do) y un apóstrofo la sube.
 * `rh` y `lh`: dedos de la derecha y de la izquierda, uno por nota de `up`.
 * Al bajar, cada mano usa los dedos que la otra usó al subir (salvo `downRh` / `downLh`).
 *
 * El libro recorre dos octavas; aquí se toca una o dos, y la bajada empieza a la misma
 * altura a la que llegó la subida.
 */
export interface Hanon {
  n: number;
  up: string;
  down: string;
  rh: string;
  lh: string;
  downRh?: string;
  downLh?: string;
  /** Octavas que se corre en el teclado, para que quepa en las 61 teclas. */
  octave?: number;
}

export const HANON: Hanon[] = [
  { n: 1, up: 'C E F G A G F E', down: 'G E D C B, C D E', rh: '12345432', lh: '54321234' },
  { n: 2, up: 'C E A G F G F E', down: 'A E C D E D E F', rh: '12543432', lh: '53123234', downRh: '52123234', downLh: '13543432' },
  { n: 3, up: 'C E A G F E F G', down: 'A E C D E F E D', rh: '12543234', lh: '53123432', downRh: '52123432', downLh: '13543234' },
  { n: 4, up: 'C D C E A G F E', down: 'A G A E C D E F', rh: '12125432', lh: '54531234' },
  { n: 5, up: 'C A G A F G E F', down: 'D E D F E G F A', rh: '15453423', lh: '51213243', downRh: '12132435', downLh: '54534231' },
  { n: 6, up: 'C A G A F A E A', down: 'A C D C E C F E', rh: '15453525', lh: '51213141', downRh: '51213143', downLh: '15453523' },
  { n: 7, up: 'C E D F E G F E', down: 'A F G E F D E F', rh: '13243543', lh: '53423134' },
  { n: 8, up: 'C E G A F G E F', down: 'A F D C E D F E', rh: '12453423', lh: '54213243' },
  { n: 9, up: 'C E F E G F A G', down: 'A F E F D E D E', rh: '12324354', lh: '54342312' },
  { n: 10, up: 'C A G F E F E F', down: 'A C D E F E F E', rh: '15432323', lh: '51234343' },
  { n: 11, up: 'C E A G A G F G', down: 'A E C D C D E D', rh: '12545434', lh: '53121232', downRh: '52121232', downLh: '13545434' },
  { n: 12, up: 'G C E D C D E C', down: 'C G E F G F E F', rh: '51321231', lh: '15345435' },
  { n: 13, up: 'E C F D G E F G', down: 'F A E G F D E F', rh: '31425345', lh: '35241321', downRh: '35241134', downLh: '31425532' },
  { n: 14, up: 'C D F E F E G F', down: 'A G E F E F D E', rh: '12434354', lh: '54232313', downLh: '12434353' },
  { n: 15, up: 'C E D F E G F A', down: 'A F G E F D E D', rh: '12132435', lh: '53423121', downRh: '53423132', downLh: '12132434' },
  { n: 16, up: 'C E D E A G F G', down: 'A E F E C D E D', rh: '13235434', lh: '53431232', downRh: '52321232' },
  { n: 17, up: 'C E A G B A G A', down: 'B F D E C D E D', rh: '12435434', lh: '54231232', downRh: '53231232' },
  { n: 18, up: 'C D F E G F D E', down: 'A G E F D E G F', rh: '12435423', lh: '54231243' },
  { n: 19, up: 'C A F G A F E G', down: 'A C E D C E F D', rh: '15345324', lh: '51321342' },
  { n: 20, up: "E G C' E' C' B C' A", down: "E' C' G E G F G F", rh: '12454342', lh: '54212324', downRh: '54213232', downLh: '12453434', octave: -1 },
];

/** Los ya comparados con el libro: solo estos se ofrecen en la Escuela. */
export const CHECKED: number[] = HANON.map((hanon) => hanon.n);

const LETTERS = 'CDEFGAB';

/** "C E B," → grados de la escala contados desde el primer Do: [0, 2, -1]. */
export const degrees = (notes: string): number[] =>
  notes.split(' ').map((token) => LETTERS.indexOf(token[0]) + 7 * (token.split("'").length - token.split(',').length));

export interface Played {
  degree: number;
  finger: number;
}

/** El ejercicio entero para una mano: sube por la escala, baja y termina en el Do. */
export function expandHanon(hanon: Hanon, hand: 'right' | 'left', octaves: number): Played[] {
  const right = hand === 'right';
  const bar = (notes: string, fingers: string, shift: number) =>
    degrees(notes).map((degree, i) => ({ degree: degree + shift, finger: Number(fingers[i]) }));
  const out: Played[] = [];
  const top = 7 * octaves;
  for (let k = 0; k < top; k++) out.push(...bar(hanon.up, right ? hanon.rh : hanon.lh, k));
  const down = right ? (hanon.downRh ?? hanon.lh) : (hanon.downLh ?? hanon.rh);
  // La bajada empieza en el compás cuya nota más alta iguala a la más alta de la subida.
  const highest = Math.max(...degrees(hanon.up)) + top - 1;
  for (let k = highest - Math.max(...degrees(hanon.down)); k >= 0; k--) out.push(...bar(hanon.down, down, k));
  out.push({ degree: 0, finger: right ? 1 : 5 });
  return out;
}
