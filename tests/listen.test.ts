import { describe, expect, it } from 'vitest';
import { Practice } from '../src/practice/engine';
import { ListenQueue, soundingNotes } from '../src/practice/listen';
import type { Note, Song } from '../src/songs/model';

const note = (midi: number, start: number, duration = 0.5): Note => ({ midi, start, duration, hand: 'right' });
const SONG: Song = { id: 't', title: 't', notes: [note(60, 0), note(62, 2), note(64, 4)], measures: [0, 2, 4] };
const listening = (loop: { from: number; to: number } | null = null) => {
  const p = new Practice(SONG, 'both', loop);
  p.listening = true;
  return p;
};

describe('escuchar', () => {
  it('avanza sola hasta el final, sin esperar ni sumar puntaje', () => {
    const p = listening();
    p.advance(3.6); // de -1.5 a 2.1
    expect(p.time).toBeCloseTo(2.1);
    expect(p.waiting).toBe(false);
    expect(p.currentStep).toBe(2);
    expect(p.press(64)).toBe('ignored');
    expect([p.hits, p.errors]).toEqual([0, 0]);
    p.advance(10);
    expect(p.finished).toBe(true);
  });

  it('respeta la pausa y repite el tramo', () => {
    const p = listening({ from: 1, to: 1 });
    p.paused = true;
    p.advance(10);
    expect(p.time).toBeCloseTo(0.5);
    p.paused = false;
    p.advance(10);
    expect(p.finished).toBe(false);
    expect(p.time).toBeCloseTo(0.5);
    expect(p.currentStep).toBe(0);
  });

  it('dice qué notas están sonando', () => {
    const all = { start: 0, end: 4.5 };
    expect(soundingNotes(SONG.notes, 2.2, all).map((n) => n.midi)).toEqual([62]);
    expect(soundingNotes(SONG.notes, 2.6, all)).toEqual([]);
  });
});

describe('mandar a sonar', () => {
  const EIGHTHS = Array.from({ length: 40 }, (_, i) => note(48 + i, i * 0.25));
  const all = { start: 0, end: 10 };

  /** Cuadros de 16 ms con un retraso que sube y baja, como con Bluetooth. */
  function run(queue: ListenQueue, from: number, to: number, speed = 1) {
    const sent: { midi: number; at: number; heard: number }[] = [];
    let time = from;
    for (let frame = 0; time <= to; frame++, time += 0.016 * speed) {
      const latency = [0.18, 0.3, 0.2, 0.25][frame % 4];
      for (const { note: n, delay } of queue.take(EIGHTHS, time, speed, latency, all)) {
        sent.push({ midi: n.midi, at: n.start, heard: time + (delay + latency) * speed });
      }
    }
    return sent;
  }

  it('cada nota sale una sola vez y a su hora aunque cambie el retraso', () => {
    for (const speed of [0.25, 1]) {
      const sent = run(new ListenQueue(), -1.5, 10, speed);
      expect(sent.map((s) => s.midi)).toEqual(EIGHTHS.map((n) => n.midi));
      for (const { at, heard } of sent) expect(heard).toBeCloseTo(at);
    }
  });

  it('un tirón de la pantalla no salta notas', () => {
    const queue = new ListenQueue();
    const sent = [];
    for (let time = -0.5; time <= 3; time += 0.1) sent.push(...queue.take(EIGHTHS, time, 1, 0, all));
    expect(sent.map((s) => s.note.midi)).toEqual(EIGHTHS.slice(0, sent.length).map((n) => n.midi));
    expect(sent.length).toBeGreaterThanOrEqual(13);
  });

  it('tras parar (pausa o salto) vuelve a mandar lo que se anuló, desde donde va', () => {
    const queue = new ListenQueue();
    expect(queue.take(EIGHTHS, 0.95, 1, 0, all).map((s) => s.note.start)).toEqual([1]);
    expect(queue.take(EIGHTHS, 0.96, 1, 0, all)).toEqual([]);
    queue.reset();
    expect(queue.take(EIGHTHS, 0.96, 1, 0, all).map((s) => s.note.start)).toEqual([1]);
    queue.reset();
    expect(queue.take(EIGHTHS, 4.9, 1, 0, all).map((s) => s.note.start)).toEqual([5]);
  });

  it('al repetir el tramo las manda otra vez', () => {
    const queue = new ListenQueue();
    const first = run(queue, -1.5, 10);
    const second = run(queue, -1.5, 10);
    expect(second.map((s) => s.midi)).toEqual(first.map((s) => s.midi));
  });

  it('no manda notas de fuera del tramo', () => {
    const queue = new ListenQueue();
    expect(queue.take(EIGHTHS, 1.99, 1, 0, { start: 2, end: 2.5 }).map((s) => s.note.start)).toEqual([2]);
    expect(queue.take(EIGHTHS, 2.45, 1, 0, { start: 2, end: 2.5 })).toEqual([]);
  });
});
