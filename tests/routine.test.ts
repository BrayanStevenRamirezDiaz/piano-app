import { describe, expect, it } from 'vitest';
import { DRILLS, stageKey, type Drill } from '../src/school/drills';
import { LESSONS } from '../src/school/lessons';
import { nextStep, routine, stepOfRoute, type StepId } from '../src/school/routine';
import { addStepTime, skipStep, type School } from '../src/school/store';

const DAY = '2026-05-30';
const NEW: School = { passed: {} };
const done = (...drills: Drill[]) =>
  Object.fromEntries(drills.flatMap((d) => d.stages.map((s) => [stageKey(d, s), 1])));
const routes = (school: School, goal = 10) => routine(school, goal, DAY).map((s) => s.route);

describe('rutina de hoy', () => {
  it('reparte la meta diaria entre los pasos', () => {
    const school = { passed: done(DRILLS[0]) };
    for (const goal of [5, 10, 20, 30]) {
      const steps = routine(school, goal, DAY);
      expect(steps.map((s) => s.id)).toEqual(['calentar', 'dedos', 'memoria', 'pedal']);
      expect(steps.map((s) => s.minutes)).toEqual([goal / 5, (goal * 2) / 5, goal / 5, goal / 5]);
    }
  });

  it('sin los cinco dedos, calentar y dedos son un solo paso', () => {
    const steps = routine(NEW, 10, DAY);
    expect(steps.map((s) => s.id)).toEqual(['calentar', 'memoria', 'pedal']);
    expect(steps[0]).toMatchObject({ name: 'Calentar y dedos', route: 'dedos-mano', minutes: 6 });
    expect(steps.map((s) => s.route)).toEqual(['dedos-mano', 'memoria-negras', `leccion-${LESSONS[0].id}`]);
  });

  it('elige lo que sigue', () => {
    const passed = { ...done(DRILLS[0], DRILLS[1]), 'memoria-negras': 1, [LESSONS[0].id]: 1 };
    expect(routes({ passed })).toEqual(['dedos-mano', 'dedos-hanon-2', 'memoria-blancas', `leccion-${LESSONS[1].id}`]);
  });

  it('con todo superado elige lo que más cuesta', () => {
    const passed: School['passed'] = {
      ...done(...DRILLS),
      ...Object.fromEntries(['negras', 'blancas', 'todas', 'saltos'].map((g) => [`memoria-${g}`, 1])),
      ...Object.fromEntries(LESSONS.map((l, i) => [l.id, 100 + i])),
      [LESSONS[2].id]: 5,
    };
    const tempo = Object.fromEntries(DRILLS.map((d) => [d.id, { bpm: 100, streak: 0 }]));
    tempo['escala-sol'] = { bpm: 68, streak: 0 };
    const fast = { ms: 500, miss: 0 };
    const stats = Object.fromEntries(
      [...['g2', 'g3'], ...Array.from({ length: 61 }, (_, i) => `k${36 + i}`)].map((id) => [id, fast]),
    );
    for (const pc of [0, 2, 4, 5, 7, 9, 11]) stats[`p${pc}`] = { ms: 3000, miss: 2 };
    expect(routes({ passed, tempo, memory: { stats } })).toEqual([
      'dedos-mano',
      'dedos-escala-sol',
      'memoria-blancas',
      `leccion-${LESSONS[2].id}`,
    ]);
  });

  it('un paso queda listo al cumplir sus minutos, y lo de ayer no cuenta', () => {
    let school = addStepTime(NEW, DAY, 'memoria', 60);
    school = addStepTime(school, DAY, 'memoria', 60);
    expect(routine(school, 10, DAY).map((s) => s.state)).toEqual(['pendiente', 'listo', 'pendiente']);
    expect(routine(school, 10, DAY)[1].seconds).toBe(120);
    expect(routine(school, 20, DAY)[1].state).toBe('pendiente');
    expect(routine(school, 10, '2026-05-31')[1].seconds).toBe(0);
    expect(addStepTime(school, '2026-05-31', 'pedal', 5).routine).toEqual({ day: '2026-05-31', seconds: { pedal: 5 }, skipped: [] });
  });

  it('saltar y seguir', () => {
    const school = skipStep(skipStep(NEW, DAY, 'memoria'), DAY, 'memoria');
    expect(school.routine!.skipped).toEqual(['memoria']);
    const steps = routine(school, 10, DAY);
    expect(steps[1].state).toBe('saltado');
    expect(nextStep(steps)!.id).toBe('calentar');
    expect(nextStep(steps, 'calentar')!.id).toBe('pedal');
    expect(nextStep(steps, 'pedal')!.id).toBe('calentar');
    const all = (['calentar', 'pedal'] as StepId[]).reduce((s, id) => skipStep(s, DAY, id), school);
    expect(nextStep(routine(all, 10, DAY))).toBeNull();
  });

  it('guardar la rutina no toca lo demás de la Escuela', () => {
    const old: School = { passed: { sigue: 7 }, tempo: { mano: { bpm: 80, streak: 1 } }, memory: { stats: {}, jump: 2 } };
    const next = skipStep(addStepTime(old, DAY, 'pedal', 3), DAY, 'dedos');
    expect(next).toMatchObject(old);
    expect(addStepTime(undefined, DAY, 'pedal', 3).passed).toEqual({});
  });

  it('cada pantalla suma a su paso', () => {
    expect(stepOfRoute('dedos-mano')).toBe('calentar');
    expect(stepOfRoute('dedos-hanon-3')).toBe('dedos');
    expect(stepOfRoute('memoria-saltos')).toBe('memoria');
    expect(stepOfRoute('leccion-dos')).toBe('pedal');
    expect(stepOfRoute('mapa')).toBeNull();
    expect(stepOfRoute('escuela')).toBeNull();
  });
});
