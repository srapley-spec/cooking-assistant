/** What was learned the last time a menu was cooked, to read before choosing again. */
import type { CookRecord, Menu } from '@cooking-assistant/core';
import { formatDate } from '../library/library-text.ts';
import { count } from '../format/words.ts';

export interface LastTime {
  title: string;
  lines: string[];
}

/**
 * `cooks` are newest first. What was never recorded is said, so that silence is not read as
 * success.
 */
export function lastTime(menu: Menu, cooks: readonly CookRecord[]): LastTime | null {
  const cook = cooks.find((one) => one.menu === menu.id);
  if (!cook) return null;
  const { feedback = [], gaps } = cook;
  const missing = gaps.length === 0 ? [] : [`${count(gaps.length, 'detail')} never recorded.`];
  return {
    title: `Last time, ${formatDate(cook.date)}`,
    lines: [...feedback.map(({ text }) => text), ...missing],
  };
}
