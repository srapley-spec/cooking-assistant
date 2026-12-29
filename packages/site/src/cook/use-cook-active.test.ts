import type { CookState } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import type { LiveCook } from '../live/cook-connection.ts';
import { cookActive } from './use-cook-active.ts';

const heard = (link: LiveCook['link'], finished?: boolean): LiveCook => ({
  link,
  heardAt: 0,
  cook: finished === undefined ? null : ({ finished } as CookState),
});

test('until the Worker has answered nobody is told that nothing is cooking', () => {
  expect(cookActive(heard('connecting'))).toBeNull();
  expect(cookActive(heard('lost'))).toBeNull();
  expect(cookActive(heard('idle'))).toBe(false);
  expect(cookActive(heard('signed-out'))).toBe(false);
});

test('a cook that has been heard of is under way until it has finished, connected or not', () => {
  expect(cookActive(heard('live', false))).toBe(true);
  expect(cookActive(heard('lost', false))).toBe(true);
  expect(cookActive(heard('live', true))).toBe(false);
  // Another may have begun since.
  expect(cookActive(heard('lost', true))).toBeNull();
});
