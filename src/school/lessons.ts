/** Las lecciones del pedal, como datos. */

/** meet: pisar y soltar · pulse: a ritmo · hold: nota que sigue · change: el cambio. */
export type LessonKind = 'meet' | 'pulse' | 'hold' | 'change';

export interface Lesson {
  id: string;
  title: string;
  /** Lo que se aprende, para la lista. */
  learn: string;
  /** Las dos frases de "Mira". */
  intro: [string, string];
  kind: LessonKind;
  /** Teclas de cada paso. Vacío si la lección es solo de pie. */
  steps: number[][];
  /** Repeticiones de las lecciones sin teclas: al probar y al medir. */
  reps: { try: number; test: number };
}

const C = 60, D = 62, E = 64, F = 65, G = 67, A = 69, B = 71, C5 = 72, D5 = 74;
const FOOT = { try: 3, test: 4 };
const singles = (...notes: number[]) => notes.map((n) => [n]);
const DO = [C, E, G], FA = [F, A, C5], SOL = [G, B, D5];

export const LESSONS: Lesson[] = [
  {
    id: 'conocelo',
    title: 'Conócelo',
    learn: 'Dónde va el pie',
    intro: ['Pon el talón en el suelo y la punta del pie derecho sobre el pedal.', 'Para pisar, baja solo la punta. El talón no se levanta.'],
    kind: 'meet',
    steps: [],
    reps: FOOT,
  },
  {
    id: 'pulso',
    title: 'Pisar con pulso',
    learn: 'Bajar y subir sin golpear',
    intro: ['Baja y sube el pie con suavidad, sin golpear el pedal.', 'Cuenta despacio: pisa en "uno", suelta en "dos".'],
    kind: 'pulse',
    steps: [],
    reps: { try: 4, test: 8 },
  },
  {
    id: 'sigue',
    title: 'Una nota que sigue',
    learn: 'Tocar, pisar, soltar la tecla',
    intro: ['Toca una tecla y, sin soltarla, pisa el pedal.', 'Ahora suelta la tecla: la nota sigue sonando.'],
    kind: 'hold',
    steps: singles(C, D, E, F, G),
    reps: FOOT,
  },
  {
    id: 'cambio',
    title: 'El cambio',
    learn: 'Cambiar de pedal sin ensuciar',
    intro: ['Toca la nota nueva y justo después sube el pie.', 'Vuelve a pisar enseguida: así no queda hueco ni se mezcla.'],
    kind: 'change',
    steps: singles(C, D, E, F, G, F, E, D, C),
    reps: FOOT,
  },
  {
    id: 'dos',
    title: 'Dos notas a la vez',
    learn: 'El mismo cambio con la mano ocupada',
    intro: ['Toca las dos teclas juntas.', 'Justo después, sube el pie y vuelve a pisar.'],
    kind: 'change',
    steps: [[C, E], [D, F], [E, G], [F, A], [E, G], [D, F], [C, E]],
    reps: FOOT,
  },
  {
    id: 'acordes',
    title: 'Acordes Do, Fa, Sol',
    learn: 'El uso real en canciones',
    intro: ['Un acorde son tres teclas juntas: verás Do, Fa y Sol.', 'Cambia el pedal después de cada acorde nuevo.'],
    kind: 'change',
    steps: [DO, FA, SOL, DO, FA, SOL, DO],
    reps: FOOT,
  },
];

export const lessonById = (id: string) => LESSONS.find((lesson) => lesson.id === id);
