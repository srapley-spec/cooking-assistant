/** Times are ISO 8601 text with an offset outside core, and milliseconds inside it. */
export const MINUTE = 60_000;
const SECOND = 1_000;

export const toMs = (iso: string): number => Date.parse(iso);

/** Whole seconds, so that a midpoint such as 17.5 minutes is written exactly. */
export const minutesToMs = (minutes: number): number =>
  Math.round((minutes * MINUTE) / SECOND) * SECOND;

export const msToMinutes = (ms: number): number => ms / MINUTE;

/** The offset an ISO time was written with, in minutes. */
export function offsetOf(iso: string): number {
  const [, sign, hours, minutes] = /([+-])(\d{2}):(\d{2})$/.exec(iso) ?? [];
  if (sign === undefined) return 0;
  return (sign === '-' ? -1 : 1) * (Number(hours) * 60 + Number(minutes));
}

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** Writes a time with the given offset, so a plan's times all read in the plan's own zone. */
export function toIso(ms: number, offsetMinutes: number): string {
  const local = new Date(ms + offsetMinutes * MINUTE).toISOString().slice(0, 19);
  const size = Math.abs(offsetMinutes);
  const sign = offsetMinutes < 0 ? '-' : '+';
  return `${local}${sign}${twoDigits(Math.floor(size / 60))}:${twoDigits(size % 60)}`;
}

/** Moves an ISO time, keeping its offset. */
export const addMinutes = (iso: string, minutes: number): string =>
  toIso(toMs(iso) + minutesToMs(minutes), offsetOf(iso));
