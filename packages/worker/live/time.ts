export const SECOND = 1000;
export const MINUTE = 60 * SECOND;

export function now(): string {
  return new Date().toISOString();
}

export function later(time: string, milliseconds: number): string {
  return new Date(Date.parse(time) + milliseconds).toISOString();
}

export function isAfter(time: string, other: string): boolean {
  return Date.parse(time) > Date.parse(other);
}

export function secondsBetween(earlier: string, time: string): number {
  return (Date.parse(time) - Date.parse(earlier)) / SECOND;
}

export const spell = (minutes: number) => `${minutes} minute${minutes === 1 ? '' : 's'}`;
