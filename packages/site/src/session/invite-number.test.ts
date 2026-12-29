import { expect, test } from 'vitest';
import { isInviteNumber, spaced } from './invite-number.ts';

test('a number is told from the household code, however it is spaced', () => {
  expect(['12345678', ' 1234 5678 '].map(isInviteNumber)).toEqual([true, true]);
  expect(['', 'the household code', '12345678901234567890'].map(isInviteNumber)).toEqual([
    false,
    false,
    false,
  ]);
});

test('a number is shown in fours', () => {
  expect([spaced('12345678'), spaced('123456')]).toEqual(['1234 5678', '1234 56']);
});
