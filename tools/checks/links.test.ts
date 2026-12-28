import { expect, test } from 'vitest';
import { inventRepository } from '../lib/invented-repository.ts';
import { linksCheck } from './links.ts';

const check = (markdown: string) =>
  linksCheck(inventRepository({ files: { 'docs/a.md': markdown, 'docs/b/c.md': '', 'd.md': '' } }));

test.each([
  '[c](b/c.md#part)',
  '[b](b/)',
  '[d](../d.md)',
  '[w](https://example.test/x)',
  '[h](#x)',
])('%s leads somewhere', (markdown) => {
  expect(check(markdown)).toEqual([]);
});

test('a link to a missing file fails', () => {
  expect(check('See [gone](b/gone.md).')).toEqual([
    { path: 'docs/a.md', message: 'links to b/gone.md, which does not exist' },
  ]);
});
