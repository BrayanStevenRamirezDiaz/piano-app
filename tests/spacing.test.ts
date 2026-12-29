import { describe, expect, it } from 'vitest';
import { Practice } from '../src/practice/engine';
import type { Note, Song } from '../src/songs/model';
import { spacing, type Bar } from '../src/ui/spacing';

/** Alto del carril en las pruebas: 3 segundos visibles, o sea 60 píxeles por segundo. */
const HEIGHT = 180;
/** La barra termina justo encima de la línea, que mide 2 píxeles. */
const ON_LINE = HEIGHT - 2;

const note = (midi: number, start: number, duration = 0.05, hand: Note['hand'] = 'right'): Note => ({
  midi,
  start,
  duration,
  hand,
});
const song = (notes: Note[], measures = [0]): Song => ({ id: 't', title: 't', notes, measures });
/** Deja correr la canción hasta que se detenga. */
const run = (p: Practice) => p.advance(10);
const playStep = (p: Practice) => {
  for (const target of p.pending()) p.press(target.midi);
};
const bottom = (bar: Bar) => bar.y + bar.h;
/** Barras de una tecla, de la primera que se toca a la última. */
const barsOf = (bars: Bar[], midi: number) => bars.filter((b) => b.midi === midi).sort((a, b) => b.y - a.y);

describe('separación de las notas que caen', () => {
  it('deja al menos 26 píxeles entre pasos muy seguidos', () => {
    const p = new Practice(song([0, 1, 2, 3, 4].map((i) => note(60 + i, 1 + i * 0.1))));
    run(p);
    const bars = spacing(p, HEIGHT).bars();
    const bottoms = [60, 61, 62, 63, 64].map((midi) => bottom(barsOf(bars, midi)[0]));
    for (let i = 1; i < bottoms.length; i++) expect(bottoms[i - 1] - bottoms[i]).toBeCloseTo(26);
  });

  it('conserva la distancia de siempre en lo lento', () => {
    const p = new Practice(song([note(60, 1, 0.5), note(62, 2, 0.5), note(64, 3, 0.5)], [0, 2]));
    run(p);
    const layout = spacing(p, HEIGHT);
    const bars = layout.bars();
    expect(bottom(barsOf(bars, 62)[0])).toBeCloseTo(ON_LINE - 60);
    expect(bottom(barsOf(bars, 64)[0])).toBeCloseTo(ON_LINE - 120);
    expect(barsOf(bars, 62)[0].h).toBeCloseTo(28); // medio segundo, menos la línea
    expect(layout.measureLines()).toContainEqual({ number: 2, y: HEIGHT - 60 });
  });

  it('separa las repeticiones de una tecla aunque las notas estén alargadas', () => {
    const p = new Practice(song([note(60, 1, 0.1), note(60, 1.1, 0.5), note(60, 1.2, 0.5)]));
    run(p);
    const bars = barsOf(spacing(p, HEIGHT).bars(), 60);
    expect(bars).toHaveLength(3);
    for (let i = 1; i < bars.length; i++) expect(bars[i - 1].y - bottom(bars[i])).toBeGreaterThan(5.9);
    for (const bar of bars) expect(bar.h).toBeGreaterThan(19.9);
  });

  it('da a las notas cortas alto para el nombre', () => {
    const p = new Practice(song([note(60, 1, 0.01)]));
    run(p);
    const [bar] = spacing(p, HEIGHT).bars();
    expect(bar.h).toBeCloseTo(20);
    expect(bottom(bar)).toBeCloseTo(ON_LINE);
  });

  it('dibuja una sola vez la misma nota de las dos manos', () => {
    const p = new Practice(song([note(60, 1, 0.5), note(60, 1.02, 1, 'left')]));
    run(p);
    const bars = spacing(p, HEIGHT).bars();
    expect(bars).toHaveLength(1);
    expect(bars[0].h).toBeCloseTo(59.2); // llega hasta donde termina la más larga
  });

  it('alinea las notas de un acorde casi simultáneo', () => {
    const p = new Practice(song([note(60, 1), note(64, 1.03), note(67, 1.035)]));
    run(p);
    const bars = spacing(p, HEIGHT).bars();
    expect(bars.map(bottom)).toEqual([ON_LINE, ON_LINE, ON_LINE]);
  });

  it('marca cada nota como viene, ahora o tocada', () => {
    const p = new Practice(song([note(60, 1, 1), note(64, 1, 1), note(62, 1.5)]));
    const layout = spacing(p, HEIGHT);
    const states = () => Object.fromEntries(layout.bars().map((b) => [b.midi, b.state]));
    run(p);
    expect(states()).toEqual({ 60: 'ahora', 64: 'ahora', 62: 'viene' });
    p.press(60);
    expect(states()).toEqual({ 60: 'tocada', 64: 'ahora', 62: 'viene' });
    p.press(64);
    expect(states()).toEqual({ 60: 'tocada', 64: 'tocada', 62: 'ahora' });
  });

  it('pone sobre la línea el paso que se espera, también al repetir un tramo', () => {
    const notes = [note(60, 0), note(62, 2), note(64, 2.1), note(65, 2.2), note(67, 4)];
    const p = new Practice(song(notes, [0, 2, 4]), 'both', { from: 1, to: 1 });
    const layout = spacing(p, HEIGHT);
    for (let turn = 0; turn < 2; turn++) {
      for (const midi of [62, 64, 65]) {
        run(p);
        const current = layout.bars().filter((b) => b.state === 'ahora');
        expect(current.map((b) => b.midi)).toEqual([midi]);
        expect(bottom(current[0])).toBeCloseTo(ON_LINE);
        playStep(p);
      }
      run(p); // llega al final del compás y vuelve
    }
  });

  it('no pide las notas de fuera del tramo que se repite', () => {
    const p = new Practice(song([note(60, 1.5), note(62, 2), note(67, 4)], [0, 2, 4]), 'both', { from: 1, to: 1 });
    const required = Object.fromEntries(spacing(p, HEIGHT).bars().map((b) => [b.midi, b.required]));
    expect(required).toEqual({ 60: false, 62: true });
  });

  it('con una sola mano separa sus pasos y atenúa la otra sin encimarla', () => {
    const notes = [
      note(60, 1),
      note(60, 1.1),
      note(48, 1, 0.5, 'left'),
      note(60, 1.05, 0.05, 'left'), // demasiado cerca de las de la derecha para dibujarla
    ];
    const p = new Practice(song(notes), 'right');
    run(p);
    const bars = spacing(p, HEIGHT).bars();
    const right = barsOf(bars, 60);
    expect(right.map((b) => b.required)).toEqual([true, true]);
    expect(bottom(right[0]) - bottom(right[1])).toBeCloseTo(26);
    expect(barsOf(bars, 48)[0]).toMatchObject({ required: false, state: 'viene' });
    expect(bars[0].midi).toBe(48); // se dibuja primero, o sea detrás
  });

  it('sigue moviéndose sin saltos antes del primer paso y después del último', () => {
    const p = new Practice(song([note(60, 1, 2), note(62, 1.1, 2)]));
    const layout = spacing(p, HEIGHT);
    const y = () => bottom(barsOf(layout.bars(), 60)[0]);
    const before = y();
    p.advance(0.5);
    expect(y() - before).toBeCloseTo(30);
    for (let i = 0; i < 2; i++) {
      run(p);
      playStep(p);
    }
    const after = bottom(barsOf(layout.bars(), 62)[0]);
    p.advance(0.5);
    expect(bottom(barsOf(layout.bars(), 62)[0]) - after).toBeCloseTo(30);
  });
});
