import { expect, test } from 'vitest';
import { approvedRemovals, isWaived, valuesOf } from './trailers.ts';

test.each([
  ['Docs: none — only a typo', true],
  ['Subject\n\nBody\n\ndocs: none - only a typo', true],
  ['Docs: none', false],
  ['Docs: none — ', false],
  ['We wrote Docs: none — here', false],
])('%j waives the docs: %s', (message, expected) => {
  expect(isWaived([message], 'Docs')).toBe(expected);
});

test('every value given for a name is found', () => {
  expect(valuesOf(['Board: A.html\nother', 'Board: B.html'], 'Board')).toEqual([
    'A.html',
    'B.html',
  ]);
});

test('a removal counts only with the approval and its date', () => {
  const messages = ['Removes feature: F9 — Sam approved 2027-01-02', 'Removes feature: F8'];
  expect([...approvedRemovals(messages, 'Removes feature')]).toEqual(['F9']);
});
