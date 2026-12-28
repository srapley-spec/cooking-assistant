/** What was learned the last time a menu was cooked, to read before choosing again. */
import type { CookRecord, Menu } from '@cooking-assistant/core';
import { formatDay } from '../format/time.ts';
import { count } from '../format/words.ts';

export interface LastTime {
  when: string;
  feedback: string[];
  /** Said when something was never recorded, so that silence is not read as success. */
  gaps: string | null;
}

/** `cooks` are newest first. */
export function lastTime(menu: Menu, cooks: readonly CookRecord[]): LastTime | null {
  const cook = cooks.find((one) => one.menu === menu.id);
  if (!cook) return null;
  const { feedback = [], gaps = [] } = cook;
  return {
    when: formatDay(cook.date),
    feedback: feedback.map(({ text }) => text),
    gaps: gaps.length === 0 ? null : `${count(gaps.length, 'detail')} never recorded.`,
  };
}
