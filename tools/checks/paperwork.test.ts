import { expect, test } from 'vitest';
import { inventRepository } from '../lib/invented-repository.ts';
import { boardCheck, docsCheck, releaseNoteCheck } from './paperwork.ts';

const code = { 'packages/core/src/a.ts': '1' };
const screen = { 'packages/site/src/screens/a/a.tsx': '1' };
const board = { 'docs/prototype/A.html': '' };

test('code needs a change to the docs, or a reason', () => {
  expect(docsCheck(inventRepository({ files: code }))).toHaveLength(1);
  expect(docsCheck(inventRepository({ files: { ...code, 'docs/a.md': '' } }))).toEqual([]);
  expect(docsCheck(inventRepository({ files: code, messages: ['Docs: none — tidy'] }))).toEqual([]);
  expect(docsCheck(inventRepository({ files: { 'a.txt': '' } }))).toEqual([]);
});

test('a release needs a note, or a reason; a test alone releases nothing', () => {
  const messages = ['Release note: none — nothing visible'];
  expect(releaseNoteCheck(inventRepository({ files: code }))).toHaveLength(1);
  for (const note of ['docs/release-notes.md', 'docs/release-notes/cards.md'])
    expect(releaseNoteCheck(inventRepository({ files: { ...code, [note]: '' } }))).toEqual([]);
  const about = { ...code, 'docs/release-notes/README.md': '' };
  expect(releaseNoteCheck(inventRepository({ files: about }))).toHaveLength(1);
  expect(releaseNoteCheck(inventRepository({ files: code, messages }))).toEqual([]);
  expect(
    releaseNoteCheck(inventRepository({ files: { 'packages/core/src/a.test.ts': '' } })),
  ).toEqual([]);
});

test('a screen names a prototype that exists', () => {
  const named = (name: string) =>
    boardCheck(inventRepository({ files: { ...screen, ...board }, messages: [`Board: ${name}`] }));
  expect(boardCheck(inventRepository({ files: screen }))).toHaveLength(1);
  expect(named('A.html')).toEqual([]);
  expect(named('B.html')).toHaveLength(1);
  expect(named('none — not drawn')).toEqual([]);
});
