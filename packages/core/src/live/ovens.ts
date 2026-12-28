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

/** Null when there is nothing to compare. An oven that is off never matches. */
export function settingMatches(
  reported: (Setting & { on: boolean }) | null,
  expected: Setting | null,
): boolean | null {
  if (!reported || !expected) return null;
  if (!reported.on) return false;
  const sameMode = expected.mode === undefined || expected.mode === reported.mode;
  const sameHeat =
    expected.temperature === undefined || expected.temperature === reported.temperature;
  return sameMode && sameHeat;
}
