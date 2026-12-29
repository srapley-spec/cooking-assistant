import type { CookRecord } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { menu } from '../../../../tests/fixtures/index.ts';
import { lastTime } from './last-time.ts';

const cook = {
  menu: menu.id,
  date: '2031-01-05',
  feedback: [{ text: 'Less stock.' }],
  gaps: ['The oven', 'The starter'],
} as unknown as CookRecord;

test('what was said last time is shown, and what was never recorded is not hidden', () => {
  expect(lastTime(menu, [cook])?.lines).toEqual(['Less stock.', '2 details never recorded.']);
  expect(lastTime(menu, [{ ...cook, gaps: [] }])?.lines).toEqual(['Less stock.']);
  expect(lastTime(menu, [{ ...cook, menu: 'another' }])).toBeNull();
});
