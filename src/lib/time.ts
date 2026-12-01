/** Dates for screens: periods, times and short day names, Nigerian style (12 Nov, 10:42). */

export type Period = 'today' | 'week' | 'month' | 'quarter';

const DAY = 24 * 60 * 60 * 1000;

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Start of the period that contains `now`. Weeks start on Monday. */
export function periodStart(period: Period, now: Date): Date {
  const today = startOfDay(now);
  switch (period) {
    case 'today':
      return today;
    case 'week': {
      const daysSinceMonday = (today.getDay() + 6) % 7;
      return new Date(today.getTime() - daysSinceMonday * DAY);
    }
    case 'month':
      return new Date(now.getFullYear(), now.getMonth(), 1);
    case 'quarter':
      return new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
  }
}

export const isSameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime();

export const daysAgo = (now: Date, days: number) => new Date(startOfDay(now).getTime() - days * DAY);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "10:42" (24-hour, as in the designs). */
export const formatTime = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

/** "12 Nov". */
export const formatDate = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;

/** "Tue 24 Nov". */
export const formatDay = (d: Date) => `${WEEKDAYS[d.getDay()]} ${formatDate(d)}`;

/** "Today", "Yesterday" or "Mon 23 Nov". */
export function relativeDay(d: Date, now: Date): string {
  if (isSameDay(d, now)) return 'Today';
  if (isSameDay(d, daysAgo(now, 1))) return 'Yesterday';
  return formatDay(d);
}

export function greeting(now: Date): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export const PERIOD_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: 'Quarter' },
] as const;
