const MINUTE = 60_000;
const CLOCK = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

/** The time on the wall where this device is. */
export const formatClock = (at: string | number): string => CLOCK.format(new Date(at));

/** "In 10 minutes", "Now", "3 minutes ago". */
export function formatAway(at: string, now: number): string {
  const minutes = Math.round((Date.parse(at) - now) / MINUTE);
  if (minutes === 0) return 'Now';
  const size = Math.abs(minutes);
  const words = `${size} ${size === 1 ? 'minute' : 'minutes'}`;
  return minutes > 0 ? `In ${words}` : `${words} ago`;
}
