import { expect, test } from 'vitest';
import { pseudonyms } from './pseudonyms.ts';

const people = [
  { id: 'robin', name: 'Robin' },
  { id: 'ann-lee', name: 'Ann-Lee' },
];
const { usedIn, repeatedIn } = pseudonyms({ people, groups: [] });

test.each(['For Robin', 'Stir.\nRobin likes it', 'a\trobin', 'cake-for-robin', 'Ann-Lee’s pie'])(
  '%j uses a name, wherever it is',
  (text) => {
    expect(usedIn({ steps: [{ text }] })).toBe(true);
    expect(usedIn({ [text]: 1 })).toBe(true);
  },
);

test.each(['Robinson', 'Anneal', 'Lee', ''])('%j uses no name', (text) => {
  expect(usedIn([text, null, 2])).toBe(false);
});

test('a made-up id is found after a line break', () => {
  expect(repeatedIn({ text: 'Stir.\nperson-1 likes it' })).toHaveLength(1);
  expect(repeatedIn({ text: 'Stir.\nperson-10 likes it' })).toEqual([]);
});
