import { describe, expect, it } from 'vitest';
import { parsePedalMessage } from '../src/midi/input';
import { classifyChange, EARLY_TOLERANCE, judgePulse, LATE_LIMIT, REPRESS_LIMIT, type PedalMove } from '../src/school/pedal';

const change = (up: number, down?: number): PedalMove[] => [
  { at: up, down: false },
  ...(down === undefined ? [] : [{ at: down, down: true }]),
];

describe('mensaje del pedal', () => {
  it('es el control 64: desde 64 está pisado', () => {
    expect(parsePedalMessage([0xb0, 64, 127])).toEqual({ down: true, channel: 1 });
    expect(parsePedalMessage([0xb2, 64, 64])).toEqual({ down: true, channel: 3 });
    expect(parsePedalMessage([0xb0, 64, 63])).toEqual({ down: false, channel: 1 });
  });
  it('ignora otros controles y las notas', () => {
    expect(parsePedalMessage([0xb0, 7, 100])).toBeNull();
    expect(parsePedalMessage([0x90, 64, 100])).toBeNull();
    expect(parsePedalMessage([0xfe])).toBeNull();
  });
});

describe('cambio de pedal (la nota suena en el segundo 10)', () => {
  it('bien: sube justo después y vuelve a pisar', () => {
    expect(classifyChange(10, change(10.2, 10.5))).toBe('good');
    expect(classifyChange(10, change(10 - EARLY_TOLERANCE / 2, 10.3))).toBe('good');
    expect(classifyChange(10, change(10 + LATE_LIMIT, 10 + LATE_LIMIT + 0.3))).toBe('good');
  });
  it('muy pronto: subió antes de tocar', () => {
    expect(classifyChange(10, change(9.5, 9.8))).toBe('early');
    expect(classifyChange(10, change(9.2))).toBe('early');
  });
  it('muy tarde: subió mucho después', () => {
    expect(classifyChange(10, change(10 + LATE_LIMIT + 0.2, 11.5))).toBe('late');
  });
  it('sin cambio: no lo movió o no volvió a pisar', () => {
    expect(classifyChange(10, [])).toBe('none');
    expect(classifyChange(10, change(10.2))).toBe('none');
    expect(classifyChange(10, change(10.2, 10.2 + REPRESS_LIMIT + 0.2))).toBe('none');
    expect(classifyChange(10, change(5, 5.3))).toBe('none');
  });
  it('un cambio bueno gana aunque antes hubiera otro', () => {
    expect(classifyChange(10, [...change(9, 9.3), ...change(10.2, 10.4)])).toBe('good');
  });
});

describe('pisar con pulso', () => {
  it('parejo y tranquilo', () => expect(judgePulse([0, 2, 4.1, 6])).toBe('good'));
  it('muy rápido, muy lento o desparejo', () => {
    expect(judgePulse([0, 0.5, 1, 1.5])).toBe('fast');
    expect(judgePulse([0, 5, 10])).toBe('slow');
    expect(judgePulse([0, 1.2, 4.5, 5.8])).toBe('uneven');
    expect(judgePulse([0])).toBe('few');
  });
});
