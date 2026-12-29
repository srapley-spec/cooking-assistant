import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import type { CheckRun } from '../merge/decide.ts';
import { GitHub } from '../merge/github.ts';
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
])('a commit whose checks have %s is passed over for the one before', async (_, checks) => {
  const choice = await choose({
    newest: checks,
    older: [run('success')],
    oldest: [run('success')],
  });
  expect(choice.commit).toBe('older');
  expect(choice.passedOver).toHaveLength(1);
});

test.each([
  ['running again', [run('success', 1), run(null, 2)]],
  ['failed since', [run('success', 1), run('failure', 2)]],
])(
  'a commit that passed and is %s still counts, so a deploy never goes back',
  async (_, checks) => {
    const choice = await choose({ live: checks, before: [run('success')] });
    expect(choice.commit).toBe('live');
  },
);

test('GitHub is asked for the attempts a re-run replaced only when they matter', async () => {
  const app = { slug: 'github-actions' };
  const asked: string[] = [];
  const fetch = (input: string | URL | Request) => {
    const { searchParams } = new URL(input as string);
    asked.push(searchParams.get('filter') ?? '');
    return Promise.resolve(Response.json({ check_runs: [{ ...run('success'), app }] }));
  };
  const github = new GitHub({ repository: 'o/r', token: 't', api: 'https://api.test', fetch });
  expect(await github.checks('live', 'all')).toHaveLength(1);
  expect(await github.checks('live')).toHaveLength(1);
  expect(asked).toEqual(['all', 'latest']);
});

test('another check passing is not enough', async () => {
  const other = { ...run('success'), name: 'other' };
  expect((await choose({ newest: [other] })).commit).toBeNull();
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
