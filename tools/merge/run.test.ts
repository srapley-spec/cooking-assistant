import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { expect, test } from 'vitest';
import { ROOT, toolConfig } from '../lib/config.ts';
import { touches, type MergeRules } from './decide.ts';
import { fakeGitHub, passBy, reviewed, shaOf } from './fake-github.ts';
import { mergeFirstReady } from './run.ts';

const rules: MergeRules = {
  base: 'main',
  method: 'merge',
  branchPrefixes: ['claude/'],
  neverMerges: [],
  startsPerCommit: 3,
  requiredChecks: [{ name: 'tests', workflow: 'tests.yml', paths: ['**'] }],
  afterMerge: [
    { workflow: 'tests.yml', paths: ['**'] },
    { workflow: 'phone.yml', paths: ['app/**'] },
  ],
};
const reviewPaths = { exempt: [], neverExempt: [] };
const merges = (writes: string[]) => writes.filter((write) => write.startsWith('PUT'));

test('the first ready pull request merges at the commit checked, and main is tested', async () => {
  const { github, writes } = fakeGitHub([{ number: 1 }, reviewed(2), reviewed(3)]);
  const { log, failures } = await mergeFirstReady(github, rules, reviewPaths);
  expect(log).toEqual([expect.stringContaining('#1: it needs an independent'), '#2: merged']);
  expect(failures).toEqual([]);
  expect(merges(writes)).toEqual([
    `PUT pulls/2/merge {"merge_method":"merge","sha":"${shaOf(2)}"}`,
  ]);
  const started = writes.filter((write) => write.includes('/dispatches'));
  expect(started).toEqual(['POST actions/workflows/tests.yml/dispatches {"ref":"main"}']);
});

const DROPPED = { conclusion: 'cancelled' };
const OTHER = { name: 'merge', conclusion: 'success' };
const startsOnly = (writes: string[]) => writes.filter((write) => write.includes('/dispatches'));

test('a check on main that GitHub dropped is started again, and nothing merges', async () => {
  const mainRuns = [OTHER, OTHER, DROPPED];
  const { github, writes } = fakeGitHub([reviewed(1)], { mainRuns });
  const { log } = await mergeFirstReady(github, rules, reviewPaths);
  expect(log[0]).toBe('main: started tests.yml again');
  expect(startsOnly(writes)).toEqual([
    'POST actions/workflows/tests.yml/dispatches {"ref":"main"}',
  ]);
  expect(merges(writes)).toEqual([]);
});

test.each([
  ['failed', [{ conclusion: 'failure' }]],
  ['ran too long on a machine', [{ conclusion: 'cancelled', machine: 7 }]],
  ['was dropped as often as allowed', [DROPPED, DROPPED, DROPPED]],
  ['is already queued again', [DROPPED, { conclusion: null }]],
])('a check on main that %s is not started again, and nothing merges', async (_, mainRuns) => {
  const { github, writes } = fakeGitHub([reviewed(1)], { mainRuns });
  await mergeFirstReady(github, rules, reviewPaths);
  expect(startsOnly(writes)).toEqual([]);
  expect(merges(writes)).toEqual([]);
});

test('a dropped check that has since passed does not hold up a merge', async () => {
  const mainRuns = [DROPPED, { conclusion: 'success' }];
  const { github, writes } = fakeGitHub([reviewed(1)], { mainRuns });
  await mergeFirstReady(github, rules, reviewPaths);
  expect(merges(writes)).toHaveLength(1);
  expect(startsOnly(writes)).toHaveLength(1);
});

test('a failing main takes the pull request that mends it, and only with main in it', async () => {
  const mainRuns = [{ conclusion: 'failure' }];
  const body = 'Mends main: a clash';
  const pulls = [reviewed(1), reviewed(2, { body, behind: 1 }), reviewed(3, { body })];
  const { github } = fakeGitHub(pulls, { mainRuns });
  const { log } = await mergeFirstReady(github, rules, reviewPaths);
  const red = expect.stringContaining('tests ended as failure on main') as string;
  expect(log).toEqual([red, red, '#3: merged']);
});

test('a comment from someone who cannot write merges nothing', async () => {
  const { github, writes } = fakeGitHub([{ number: 1, comments: [passBy('passer-by', 1)] }]);
  await mergeFirstReady(github, rules, reviewPaths);
  expect(writes).toEqual([expect.stringMatching(/^POST statuses\/1{40} .*"state":"pending"/)]);
});

test('a file moved out of a protected folder still counts as a change there', async () => {
  const { github, writes } = fakeGitHub([reviewed(1)]);
  const protecting = { ...rules, neverMerges: ['old/**'] };
  const { log } = await mergeFirstReady(github, protecting, reviewPaths);
  expect(log).toEqual([expect.stringContaining('only Sam merges')]);
  expect(merges(writes)).toEqual([]);
});

test('a verdict on the second page of comments is read', async () => {
  const chat = Array.from({ length: 99 }, () => ({ body: 'hm', user: { login: 'writer' } }));
  const changesNeeded = { body: '9.1 CHANGES NEEDED', user: { login: 'writer' } };
  const comments = [passBy('writer', 1), ...chat, changesNeeded];
  const { github, writes } = fakeGitHub([{ number: 1, comments }]);
  await mergeFirstReady(github, rules, reviewPaths);
  expect(merges(writes)).toEqual([]);
});

test('a list of files that GitHub cut short merges nothing', async () => {
  const { github, writes } = fakeGitHub([reviewed(1, { changedFiles: 2 })]);
  await mergeFirstReady(github, rules, reviewPaths);
  expect(merges(writes)).toEqual([]);
});

test('GitHub is asked again while it works out whether a pull request merges cleanly', async () => {
  const { github, writes, waits } = fakeGitHub([reviewed(1, { mergeable: [null, null, true] })]);
  await mergeFirstReady(github, rules, reviewPaths);
  expect(waits).toHaveLength(2);
  expect(merges(writes)).toHaveLength(1);
});

test('if GitHub never works it out, the next pull request still gets its turn', async () => {
  const { github } = fakeGitHub([reviewed(1, { mergeable: [null] }), reviewed(2)]);
  const { log } = await mergeFirstReady(github, rules, reviewPaths);
  expect(log).toEqual([expect.stringContaining('still working out'), '#2: merged']);
});

test('a failed status is reported and does not stop the pull requests after it', async () => {
  const { github } = fakeGitHub([{ number: 1 }, reviewed(2)], { refuses: /^POST statuses\/1/ });
  const { log, failures } = await mergeFirstReady(github, rules, reviewPaths);
  expect(log.at(-1)).toBe('#2: merged');
  expect(failures).toEqual([expect.stringContaining('#1: POST statuses')]);
});

test('a refused merge moves on to the next pull request', async () => {
  const { github } = fakeGitHub([reviewed(1), reviewed(2)], { refuses: /^PUT pulls\/1/ });
  const { log, failures } = await mergeFirstReady(github, rules, reviewPaths);
  expect(log).toEqual(['#2: merged']);
  expect(failures).toHaveLength(1);
});

test('after a merge main is tested even if the status fails, and nothing else merges', async () => {
  const { github, writes } = fakeGitHub([reviewed(1), reviewed(2)], { refuses: /^POST statuses/ });
  const { failures } = await mergeFirstReady(github, rules, reviewPaths);
  expect(writes.some((write) => write.includes('tests.yml/dispatches'))).toBe(true);
  expect(merges(writes)).toHaveLength(1);
  expect(failures).toHaveLength(1);
});

/** Every file of ours that a script loads, itself included. */
function loadedBy(path: string, seen = new Set<string>()): Set<string> {
  if (seen.has(path)) return seen;
  seen.add(path);
  const source = readFileSync(posix.join(ROOT, path), 'utf8');
  for (const [, target = ''] of source.matchAll(/from '(\.[^']+)'/g)) {
    loadedBy(posix.join(posix.dirname(path), target), seen);
  }
  return seen;
}

test('the pipeline never merges a change to the files that decide what it merges', () => {
  const real = toolConfig<MergeRules>('merge');
  const scripts = [
    'tools/merge/run.ts',
    'tools/deploy/ready.ts',
    'tools/deploy/data-changed.ts',
  ].flatMap((path) => [...loadedBy(path)]);
  const data = [
    'tools/config/merge.json',
    'docs/review-paths.json',
    '.github/workflows/checks.yml',
  ];
  expect(scripts).toContain('tools/lib/globs.ts');
  const unprotected = [...scripts, ...data].filter((path) => !touches([path], real.neverMerges));
  expect(unprotected).toEqual([]);
});
