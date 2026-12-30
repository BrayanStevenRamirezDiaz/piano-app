/** Los ejercicios de dedos, sus etapas y una vuelta por uno de ellos. Sin pantalla. */
import { Practice } from '../practice/engine';
import type { Hand, Note, Song } from '../songs/model';
import type { Hit } from './evenness';
import { expandHanon, HANON, type Played } from './hanon';

export type StageId = 'derecha' | 'izquierda' | 'juntas' | 'dos' | 'espejo' | 'paralelo';

export const STAGE_NAMES: Record<StageId, string> = {
  derecha: 'Mano derecha',
  izquierda: 'Mano izquierda',
  juntas: 'Las dos juntas',
  dos: 'Dos octavas',
  espejo: 'Juntas en espejo',
  paralelo: 'Juntas en paralelo',
};

export type Group = 'mano' | 'hanon' | 'escala' | 'arpegio';

export interface Drill {
  id: string;
  group: Group;
  title: string;
  /** Nombre corto para la estrella. */
  label: string;
  /** Las frases de "Mira". */
  intro: string[];
  stages: StageId[];
  /** Notas por compás. */
  bar: number;
  /** [tecla, dedo] de cada nota de cada mano; vacío si esa mano descansa. */
  hands(stage: StageId): Record<Hand, [midi: number, finger: number][]>;
}

/** Semitonos de cada grado de la escala mayor. */
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** La tecla de un grado contado desde `tonic`. */
export const keyOf = (tonic: number, degree: number) => tonic + 12 * Math.floor(degree / 7) + MAJOR[((degree % 7) + 7) % 7];

const toKeys = (tonic: number, notes: Played[]) => notes.map((n): [number, number] => [keyOf(tonic, n.degree), n.finger]);

/** Arma las dos manos según la etapa. `play` da las notas de una mano. */
function byStage(stage: StageId, tonic: number, play: (hand: Hand, octaves: number) => Played[]) {
  const octaves = stage === 'dos' ? 2 : 1;
  return {
    right: stage === 'izquierda' ? [] : toKeys(tonic, play('right', octaves)),
    left: stage === 'derecha' ? [] : toKeys(tonic - 12, play('left', octaves)),
  };
}

const zip = (notes: number[], fingers: string): Played[] => notes.map((degree, i) => ({ degree, finger: Number(fingers[i]) }));
/** Sube y vuelve a bajar, sin repetir la de arriba. */
const upAndDown = <T>(up: T[]) => [...up, ...up.slice(0, -1).reverse()];

const BOTH: StageId[] = ['derecha', 'izquierda', 'juntas', 'dos'];

const FIVE: Drill = {
  id: 'mano',
  group: 'mano',
  title: 'La mano y los cinco dedos',
  label: 'M',
  intro: [
    'Mano redonda, como si sostuvieras una pelota. Muñeca suelta y a la altura de las teclas.',
    'Los dedos tienen número: el pulgar es el 1 y el meñique el 5, en las dos manos.',
    'Cada dedo se queda en su tecla: de Do a Sol.',
  ],
  stages: ['derecha', 'izquierda', 'espejo', 'paralelo'],
  bar: 8,
  hands(stage) {
    const up = [0, 1, 2, 3, 4];
    // En espejo la izquierda hace los mismos dedos: baja desde el pulgar.
    const left = stage === 'espejo' ? zip([...up].reverse(), '12345') : zip(up, '54321');
    return {
      right: stage === 'izquierda' ? [] : toKeys(60, upAndDown(zip(up, '12345'))),
      left: stage === 'derecha' ? [] : toKeys(48, upAndDown(left)),
    };
  },
};

const HANON_DRILLS: Drill[] = HANON.map((hanon) => ({
  id: `hanon-${hanon.n}`,
  group: 'hanon',
  title: `Hanon ${hanon.n}`,
  label: String(hanon.n),
  intro: [
    'El mismo dibujo de ocho notas sube por las teclas blancas y luego baja.',
    'Levanta bien cada dedo, sin apretar. Primero parejo, después rápido.',
  ],
  stages: BOTH,
  bar: 8,
  hands: (stage) => byStage(stage, 60 + 12 * (hanon.octave ?? 0), (hand, octaves) => expandHanon(hanon, hand, octaves)),
}));

/** Dedos al subir, para una y para dos octavas. */
type Fingers = Record<Hand, [one: string, two: string]>;

function ladder(group: 'escala' | 'arpegio', name: string, tonic: number, fingers: Fingers): Drill {
  const scale = group === 'escala';
  /** Grados de una octava: la escala entera o solo las notas del acorde. */
  const octave = scale ? [0, 1, 2, 3, 4, 5, 6] : [0, 2, 4];
  return {
    id: `${group}-${name.toLowerCase()}`,
    group,
    title: `${scale ? 'Escala' : 'Arpegio'} de ${name}`,
    label: name,
    intro: scale
      ? [
          'Una escala usa más de cinco teclas: el pulgar pasa por debajo de la mano.',
          'Al bajar, los dedos 3 o 4 pasan por encima del pulgar. Sin girar la muñeca.',
        ]
      : [
          'Un arpegio son las notas de un acorde, una por una.',
          'Deja que la mano viaje de lado; el pulgar pasa por debajo sin prisa.',
        ],
    stages: BOTH,
    bar: scale ? 8 : 4,
    hands: (stage) =>
      byStage(stage, tonic, (hand, octaves) => {
        const up = Array.from({ length: octaves }, (_, o) => octave.map((d) => d + o * 7)).flat();
        return upAndDown(zip([...up, octaves * 7], fingers[hand][octaves - 1]));
      }),
  };
}

const C_SCALE: Fingers = { right: ['12312345', '123123412312345'], left: ['54321321', '543213214321321'] };
const F_SCALE: Fingers = { right: ['12341234', '123412312341234'], left: C_SCALE.left };
const ARPEGGIO: Fingers = { right: ['1235', '1231235'], left: ['5421', '5421421'] };

export const DRILLS: Drill[] = [
  FIVE,
  ...HANON_DRILLS,
  ladder('escala', 'Do', 60, C_SCALE),
  ladder('escala', 'Sol', 55, C_SCALE),
  ladder('escala', 'Fa', 53, F_SCALE),
  ladder('arpegio', 'Do', 60, ARPEGGIO),
  ladder('arpegio', 'Fa', 53, ARPEGGIO),
  ladder('arpegio', 'Sol', 55, ARPEGGIO),
];

export const drillById = (id: string) => DRILLS.find((drill) => drill.id === id);
export const stageKey = (drill: Drill, stage: StageId) => `dedos-${drill.id}:${stage}`;
/** La estrella se enciende cuando todas las etapas están superadas. */
export const drillDone = (drill: Drill, passed: Record<string, number>) => drill.stages.every((s) => stageKey(drill, s) in passed);

/** La etapa como canción: una nota por pulso y cada una con su dedo. */
export function drillSong(drill: Drill, stage: StageId, bpm: number): Song {
  const beat = 60 / bpm;
  const hands = drill.hands(stage);
  const notes: Note[] = (['right', 'left'] as const).flatMap((hand) =>
    hands[hand].map(([midi, finger], i) => ({ midi, finger, hand, start: i * beat, duration: beat * 0.9 })),
  );
  const length = Math.max(hands.right.length, hands.left.length);
  return {
    id: stageKey(drill, stage),
    title: drill.title,
    notes,
    measures: Array.from({ length: Math.ceil(length / drill.bar) }, (_, i) => i * drill.bar * beat),
  };
}

export type Round = ReturnType<typeof createRound>;

/** Una vuelta: espera cada nota (aunque llegue antes) y anota lo que se tocó. */
export function createRound(song: Song) {
  const practice = new Practice(song);
  practice.freeTempo = true;
  const byStep = new Map<string, Note>();
  for (const note of song.notes) byStep.set(`${practice.stepOf(note)} ${note.midi}`, note);
  const hits: Hit[] = [];
  /** Paso en que se iba con cada tecla equivocada. */
  const wrong: number[] = [];
  const steps = practice.stepTimes.length;

  return {
    practice,
    hits,
    wrong,
    steps,
    get done() {
      return practice.currentStep >= steps;
    },
    /** `velocity`: null si la tecla no mide la fuerza (pantalla o teclado de la PC). */
    press(midi: number, at: number, velocity: number | null) {
      const step = practice.currentStep;
      const result = practice.press(midi);
      if (result === 'wrong') wrong.push(step);
      const note = result === 'hit' ? byStep.get(`${step} ${midi}`) : undefined;
      if (note) hits.push({ step, hand: note.hand, finger: note.finger!, at, velocity });
      return result;
    },
  };
}
