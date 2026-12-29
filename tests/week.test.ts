import { describe, expect, it } from 'vitest';
import { lastWeek, totalStars } from '../src/songs/week';

describe('últimos 7 días', () => {
  const today = new Date(2027, 0, 2, 0, 30); // sábado

  it('va desde hace seis días hasta hoy, cruzando el año', () => {
    const week = lastWeek({}, today, 10);
    expect(week).toHaveLength(7);
    expect(week[0].key).toBe('2026-12-27');
    expect(week[6]).toEqual({ key: '2027-01-02', label: 'sáb', minutes: 0, goal: 10, met: false, today: true });
    expect(week.map((d) => d.label)).toEqual(['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']);
  });

  it('cada día pasado usa su meta; hoy usa la nueva', () => {
    const days = { '2027-01-01': { seconds: 330, goal: 5 }, '2027-01-02': { seconds: 330, goal: 5 } };
    const [yesterday, now] = lastWeek(days, today, 10).slice(-2);
    expect(yesterday).toMatchObject({ minutes: 5, goal: 5, met: true });
    expect(now).toMatchObject({ minutes: 5, goal: 10, met: false });
  });

  it('suma las estrellas ganadas', () => {
    expect(totalStars([undefined, 50, 85, 100])).toBe(6);
    expect(totalStars([])).toBe(0);
  });
});
