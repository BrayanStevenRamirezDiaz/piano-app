import { describe, expect, it } from 'vitest';
import { LESSONS, lessonById } from '../src/school/lessons';
import { createRun, type Run } from '../src/school/run';
import { nextLessonId, passLesson } from '../src/school/store';
import { onKeyboard } from '../src/songs/model';

const run = (id: string, mode: 'try' | 'test' = 'test') => createRun(lessonById(id)!, mode);
const press = (r: Run, at: number) => r.pending().forEach((midi) => r.noteOn(midi, at));

describe('lecciones', () => {
  it('son seis y sus notas caben en el teclado', () => {
    expect(LESSONS.map((l) => l.id)).toEqual(['conocelo', 'pulso', 'sigue', 'cambio', 'dos', 'acordes']);
    for (const lesson of LESSONS) for (const step of lesson.steps) for (const midi of step) expect(onKeyboard(midi)).toBe(true);
  });

  it('conócelo: se supera pisando y soltando', () => {
    const r = run('conocelo');
    for (let i = 0; i < r.total; i++) {
      r.pedal(true, i);
      r.pedal(false, i + 0.5);
    }
    expect(r.done).toBe(true);
    expect(r.result().passed).toBe(true);
  });

  it('pulso: avisa si va muy rápido', () => {
    const r = run('pulso');
    for (let i = 0; i < r.total; i++) {
      r.pedal(true, i * 0.4);
      r.pedal(false, i * 0.4 + 0.2);
    }
    expect(r.done).toBe(true);
    expect(r.result().passed).toBe(false);
    expect(r.result().tip).toContain('rápido');
  });

  it('nota que sigue: hay que pisar antes de soltar la tecla', () => {
    for (const [pedalFirst, passed] of [[true, true], [false, false]]) {
      const r = run('sigue');
      let t = 0;
      while (!r.done) {
        const [midi] = r.pending();
        r.noteOn(midi, t);
        if (pedalFirst) r.pedal(true, t + 0.3);
        r.noteOff(midi, t + 0.6);
        if (!pedalFirst) r.pedal(true, t + 0.9);
        r.pedal(false, t + 1.5);
        t += 3;
      }
      expect(r.result().passed).toBe(passed);
    }
  });

  it('cambio: la primera nota solo prepara y las demás se miden', () => {
    const r = run('cambio');
    expect(r.total).toBe(lessonById('cambio')!.steps.length - 1);
    press(r, 0);
    r.pedal(true, 0.3);
    for (let t = 3; !r.done; t += 3) {
      press(r, t);
      r.pedal(false, t + 0.2);
      r.pedal(true, t + 0.5);
    }
    expect(r.result()).toMatchObject({ good: r.total, passed: true });
  });

  it('cambio: muy pronto se avisa al pasar a la nota siguiente o al esperar', () => {
    const r = run('cambio');
    press(r, 0);
    r.pedal(true, 0.3);
    r.pedal(false, 2.5);
    r.pedal(true, 2.8);
    press(r, 3);
    r.tick(3.5);
    expect(r.feedback).toBeNull();
    r.tick(6);
    expect(r.feedback).toEqual({ ok: false, text: 'Muy pronto: quedó un hueco' });
  });

  it('cambio: sin mover el pie no se supera y el consejo lo dice', () => {
    const r = run('dos');
    press(r, 0);
    r.pedal(true, 0.3);
    for (let t = 3; !r.done; t += 3) {
      press(r, t);
      r.tick(t + 2.5);
    }
    expect(r.result().passed).toBe(false);
    expect(r.result().tip).toContain('vuelve a pisar');
  });

  it('una tecla equivocada no avanza', () => {
    const r = run('acordes');
    const wanted = r.pending();
    r.noteOn(37, 0);
    expect(r.pending()).toEqual(wanted);
    expect(r.feedback?.ok).toBe(false);
  });
});

describe('avance de la Escuela', () => {
  it('marca la que sigue sin bloquear nada', () => {
    const ids = LESSONS.map((l) => l.id);
    expect(nextLessonId(ids, {})).toBe('conocelo');
    const saved = passLesson(passLesson(undefined, 'conocelo', 1), 'cambio', 2);
    expect(saved.passed).toEqual({ conocelo: 1, cambio: 2 });
    expect(nextLessonId(ids, saved.passed)).toBe('pulso');
    expect(nextLessonId(['conocelo'], saved.passed)).toBeNull();
  });
});

describe('primer cambio limpio', () => {
  it('se sabe apenas sale un cambio bueno', () => {
    const r = run('cambio');
    press(r, 0);
    r.pedal(true, 0.3);
    press(r, 3);
    expect(r.changed).toBe(false);
    r.pedal(false, 3.2);
    r.pedal(true, 3.5);
    expect(r.changed).toBe(true);
  });

  it('pisar y soltar en otra lección no cuenta como cambio', () => {
    const r = run('conocelo');
    r.pedal(true, 0);
    r.pedal(false, 1);
    expect(r.changed).toBe(false);
  });
});
