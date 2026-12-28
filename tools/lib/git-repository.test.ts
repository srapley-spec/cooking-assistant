import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { openRepository } from './git-repository.ts';

const root = mkdtempSync(join(tmpdir(), 'invented-'));
const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.test', ...args], {
    cwd: root,
    stdio: 'pipe',
  });
const write = (path: string, text: string) => writeFileSync(join(root, path), text);

beforeAll(() => {
  git('init', '-q', '-b', 'main');
  write('kept é.txt', 'before');
  write('gone.txt', 'bye');
  write('old name.txt', 'moved without a change');
  git('add', '.');
  git('commit', '-q', '-m', 'First');
  git('checkout', '-q', '-b', 'work');
  write('kept é.txt', 'after');
  git('mv', 'old name.txt', 'moved.txt');
  unlinkSync(join(root, 'gone.txt'));
  write('new.txt', 'hello');
  git('add', '.');
  git('commit', '-q', '-m', 'Second\n\nDocs: none — test');
  write('untracked.txt', 'draft');
});

afterAll(() => rmSync(root, { recursive: true }));

test('a branch is compared with the base, including files not yet committed', () => {
  const repository = openRepository(root, { BASE_REF: 'main', PR_BODY: 'Description' });
  expect(repository.files).toEqual(['kept é.txt', 'moved.txt', 'new.txt', 'untracked.txt']);
  expect(repository.changes).toEqual([
    { path: 'gone.txt', kind: 'deleted' },
    { path: 'kept é.txt', kind: 'modified' },
    { path: 'moved.txt', kind: 'added' },
    { path: 'new.txt', kind: 'added' },
    { path: 'old name.txt', kind: 'deleted' },
    { path: 'untracked.txt', kind: 'added' },
  ]);
  expect(repository.readBase('kept é.txt')).toBe('before');
  expect(repository.readBase('new.txt')).toBeNull();
  expect(repository.messages).toEqual(['Second\n\nDocs: none — test', 'Description']);
});

test('a missing base branch is an error, not an empty comparison', () => {
  expect(() => openRepository(root, { BASE_REF: 'nowhere' })).toThrow();
});
