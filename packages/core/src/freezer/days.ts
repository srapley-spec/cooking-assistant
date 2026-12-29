/** Calendar days written as `2031-01-05`. No clock and no time zone. */
const DAY = 86_400_000;

const write = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (day: string, days: number): string => write(Date.parse(day) + days * DAY);

/** The same day of another month, or that month's last day when it is shorter. */
export function addMonths(day: string, months: number): string {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return write(Date.UTC(year, month - 1 + months, Math.min(date, last)));
}

export const startOfMonth = (day: string): string => `${day.slice(0, 7)}-01`;
