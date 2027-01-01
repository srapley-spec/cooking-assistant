import { expect, test } from 'vitest';
import { readsAsRequest } from './reads-as-request.ts';

test.each([
  'I have plain flour and strong white flour but no self raising.',
  'We’ve run out of butter',
  'oil instead of butter',
  'No self-raising flour',
  'swap the cream for yoghurt',
  'Use plain flour',
  "I don't have eggs",
])('"%s" is something to do', (words) => {
  expect(readsAsRequest(words)).toBe(true);
});

test.each([
  'Sea salt',
  'butternut squash',
  'chicken thighs, skin on',
  'no-knead dough',
  'kiwi',
  'user-friendly yeast',
  'plain flour, plus extra for dusting',
  'beef mince (not too lean)',
])('"%s" is an ingredient', (words) => {
  expect(readsAsRequest(words)).toBe(false);
});
