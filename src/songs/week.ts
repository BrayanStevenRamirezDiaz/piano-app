/** Resumen para la pantalla de progreso. Es cálculo puro. */
import { dayKey, stars, type Days } from './progress';

const NAMES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

export interface WeekDay {
  key: string;
  label: string;
  minutes: number;
  goal: number;
  met: boolean;
  today: boolean;
}

/** Los últimos 7 días, del más antiguo a hoy. Como en la racha, hoy se mide con la meta actual. */
export function lastWeek(days: Days, today: Date, goal: number): WeekDay[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i, 12);
    const key = dayKey(date);
    const isToday = i === 6;
    const seconds = days[key]?.seconds ?? 0;
    const target = isToday ? goal : (days[key]?.goal ?? goal);
    return {
      key,
      label: NAMES[date.getDay()],
      minutes: Math.floor(seconds / 60),
      goal: target,
      met: seconds >= target * 60,
      today: isToday,
    };
  });
}

export const totalStars = (bests: (number | undefined)[]) => bests.reduce<number>((sum, best) => sum + stars(best), 0);
