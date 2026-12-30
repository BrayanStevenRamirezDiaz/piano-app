/**
 * Hanon, "El pianista virtuoso", ejercicios 1 a 20, como datos.
 * Escritos de memoria: hay que compararlos nota por nota con una edición de dominio público
 * antes de publicarlos (los marcados "DUDOSO" son los menos seguros).
 *
 * Cómo se lee: `up` es el primer compás que sube y `down` el último compás que baja,
 * tal como se ven en la partitura. C D E F G A B son Do Re Mi Fa Sol La Si;
 * una coma baja la nota una octava (B, está bajo el primer Do) y un apóstrofo la sube.
 * `rh` y `lh`: dedos de la derecha y de la izquierda, uno por nota de `up`.
 * Al bajar, cada mano usa los dedos que la otra usó al subir (salvo `downRh` / `downLh`).
 */
export interface Hanon {
  n: number;
  up: string;
  down: string;
  rh: string;
  lh: string;
  downRh?: string;
  downLh?: string;
}

/** Los ya comparados con el libro: solo estos se ofrecen en la Escuela. */
export const CHECKED: number[] = [];

export const HANON: Hanon[] = [
  { n: 1, up: 'C E F G A G F E', down: 'G E D C B, C D E', rh: '12345432', lh: '54321234' },
  { n: 2, up: 'C E A G F G F E', down: 'G E B, C D C D E', rh: '12543432', lh: '53123234' },
  { n: 3, up: 'C E A G F E D E', down: 'G E B, C D E F E', rh: '12543212', lh: '53123454' },
  { n: 4, up: 'C D C E A G F E', down: 'G F G E B, C D E', rh: '12125432', lh: '54531234' },
  { n: 5, up: 'C A G A F G E F', down: 'G B, C B, D C E D', rh: '15453423', lh: '51213243' },
  { n: 6, up: 'C A G A F A E A', down: 'G B, C B, D B, E B,', rh: '15453525', lh: '51213141' },
  { n: 7, up: 'C E D F E G F E', down: 'G E F D E C D E', rh: '13243543', lh: '53423123' },
  { n: 8, up: 'C E G A F G E F', down: 'G E C B, D C E D', rh: '12453423', lh: '54213243' },
  { n: 9, up: 'C E F E G F A G', down: 'G E D E C D B, C', rh: '12324354', lh: '54342312' },
  { n: 10, up: 'C A G F G F E F', down: 'G B, C D C D E D', rh: '15434323', lh: '51232343' },
  { n: 11, up: 'C E A G A G F G', down: 'G E B, C B, C D C', rh: '12545434', lh: '53121232' },
  // Del 12 al 20: DUDOSO. Hay que copiarlos de la partitura.
  { n: 12, up: 'C G E F D E C D', down: 'G C E D F E G F', rh: '15342312', lh: '51324354' },
  { n: 13, up: 'E C F D G E F G', down: 'E G D F C E D C', rh: '31425345', lh: '35241321' },
  { n: 14, up: 'C D F E F E G F', down: 'G F D E D E C D', rh: '12434354', lh: '54232312' },
  { n: 15, up: 'C E D F E G F A', down: 'G E F D E C D B,', rh: '12132435', lh: '54534231' },
  { n: 16, up: 'C E D E F A G A', down: 'G E F E D B, C B,', rh: '13232545', lh: '53434121' },
  { n: 17, up: 'C E G F A G F E', down: 'G E C D B, C D E', rh: '12435432', lh: '54231234' },
  { n: 18, up: 'C D F E G F D E', down: 'G F D E C D F E', rh: '12435423', lh: '54231243' },
  { n: 19, up: 'C A F G A F E G', down: 'G B, D C B, D E C', rh: '15345324', lh: '51321342' },
  { n: 20, up: 'E C G E A F E F', down: 'E G C E B, D E D', rh: '31425323', lh: '35241343' },
];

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
  for (let k = top; k >= 0; k--) out.push(...bar(hanon.down, down, k));
  out.push({ degree: 0, finger: right ? 1 : 5 });
  return out;
}
