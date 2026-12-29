import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import type { CheckRun } from '../merge/decide.ts';
import { commitsOfMain, newestPassed, outputLine, refusal } from './ready.ts';

const run = (conclusion: string | null, id = 1): CheckRun => ({
  id,
  name: 'tests',
  status: conclusion ? 'completed' : 'in_progress',
  conclusion,
});

/** Main's commits, newest first, each with its checks. */
const choose = (main: Record<string, CheckRun[]>) =>
  newestPassed(Object.keys(main), 'tests', (commit) => Promise.resolve(main[commit] ?? []));

test('the newest commit is deployed when its checks passed', async () => {
  const choice = await choose({ newest: [run('success')], older: [run('success')] });
  expect(choice).toEqual({ commit: 'newest', passedOver: [] });
});

test.each([
  ['not run', []],
  ['running', [run(null)]],
  ['failed', [run('failure')]],
  ['failed since they passed', [run('success', 1), run('failure', 2)]],
])('a commit whose checks have %s is passed over for the one before', async (_, checks) => {
  const choice = await choose({
    newest: checks,
    older: [run('success')],
    oldest: [run('success')],
  });
  expect(choice.commit).toBe('older');
  expect(choice.passedOver).toHaveLength(1);
});

test('nothing is deployed when no commit has passed', async () => {
  const choice = await choose({ newest: [run(null)], older: [run('failure')] });
  expect(choice.commit).toBeNull();
});

test('only the commits main itself has been at are considered, newest first', () => {
  const folder = mkdtempSync(join(tmpdir(), 'ready-'));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: folder,
      encoding: 'utf8',
    }).trim();
  const commit = (message: string) => {
    git('commit', '--allow-empty', '--message', message);
    return git('rev-parse', 'HEAD');
  };
  git('init', '--quiet', '--initial-branch', 'main');
  const first = commit('first');
  git('checkout', '--quiet', '-b', 'change');
  const inside = commit('inside the pull request');
  git('checkout', '--quiet', 'main');
  git('merge', '--quiet', '--no-ff', '--message', 'merge', 'change');
  const merged = git('rev-parse', 'HEAD');

  expect(commitsOfMain(merged, 5, folder)).toEqual([merged, first]);
  expect(commitsOfMain(merged, 5, folder)).not.toContain(inside);
  expect(commitsOfMain(merged, 1, folder)).toEqual([merged]);
});

test('nothing is deployed while a contract may still change freely', () => {
  expect(refusal(['schemas/**'])).not.toBeNull();
  expect(refusal([])).toBeNull();
});

test('the workflow is told a commit only when there is one', () => {
  expect(outputLine('abc')).toBe('commit=abc\n');
  expect(outputLine(null)).toBe('commit=\n');
});
