import type { Setting } from '../types.ts';
import type { CookStep } from './types.ts';

/** What the steps under way need from one oven. The one that started last decides. */
export function expectedSetting(steps: CookStep[], oven: string): Setting | null {
  const using = steps
    .filter((step) => step.equipment === oven && step.setting !== undefined)
    .filter((step) => step.status === 'under-way' || step.status === 'due')
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
  return using[0]?.setting ?? null;
}

/**
 * Null when there is nothing to compare, or when the oven does not say something the step asks
 * for. An oven that is off never matches.
 */
export function settingMatches(
  reported: (Setting & { on: boolean }) | null,
  expected: Setting | null,
): boolean | null {
  if (!reported || !expected) return null;
  if (!reported.on) return false;
  const asked = (['mode', 'temperature'] as const).filter((key) => expected[key] !== undefined);
  const told = asked.filter((key) => reported[key] !== undefined);
  if (told.some((key) => reported[key] !== expected[key])) return false;
  return told.length === asked.length ? true : null;
}
