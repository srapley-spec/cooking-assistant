import { expect, test } from 'vitest';
import { reasonsNotToMerge, type CheckRun, type Facts, type PullRequest } from './decide.ts';

const HEAD = 'a'.repeat(40);
const run = (name: string, conclusion: string | null = 'success', id = 1): CheckRun => ({
  id,
  name,
  status: conclusion ? 'completed' : 'in_progress',
  conclusion,
});

const ready: PullRequest = {
  number: 1,
  title: 'A change',
  headSha: HEAD,
  headBranch: 'claude/change',
  headRepository: 'o/r',
  base: 'main',
  body: '',
  holdsBase: false,
  draft: false,
  mergeable: true,
  paths: ['src/a.ts'],
  changedFiles: 1,
  listedFiles: 1,
  comments: [{ body: `9.1 PASS ${HEAD}`, canWrite: true }],
  checks: [run('tests')],
};

const facts: Facts = {
  repository: 'o/r',
  pullRequest: ready,
  baseChecks: [run('tests')],
  rules: {
    base: 'main',
    method: 'merge',
    branchPrefixes: ['claude/', 'codex/'],
    neverMerges: ['.github/**'],
    startsPerCommit: 2,
    requiredChecks: [
      { name: 'tests', workflow: 'tests.yml', paths: ['**'] },
      { name: 'phone', workflow: 'phone.yml', paths: ['app/**'] },
    ],
    afterMerge: [],
  },
  reviewPaths: { exempt: ['docs/**'], neverExempt: [] },
};

const reasonsFor = (pullRequest: Partial<PullRequest>, more: Partial<Facts> = {}) =>
  reasonsNotToMerge({ ...facts, ...more, pullRequest: { ...ready, ...pullRequest } });

test('a green, reviewed pull request merges', () => {
  expect(reasonsFor({})).toEqual([]);
});

test.each<[string, Partial<PullRequest>, string]>([
  ['a draft', { draft: true }, 'draft'],
  ['a fork', { headRepository: 'x/r' }, 'fork'],
  ['a deleted fork', { headRepository: null }, 'fork'],
  ['another base', { base: 'release' }, 'not aimed at main'],
  ['a person’s branch', { headBranch: 'sam/idea' }, 'does not start with'],
  ['a workflow change', { paths: ['src/a.ts', '.github/workflows/a.yml'] }, 'only Sam merges'],
  ['a file list cut short', { changedFiles: 3001 }, 'did not list every file'],
])('%s is refused', (_, change, reason) => {
  expect(reasonsFor(change)).toEqual([expect.stringContaining(reason)]);
});

test.each<[string, Partial<PullRequest>, string]>([
  ['a missing check', { checks: [] }, 'tests has not run on this commit'],
  ['a running check', { checks: [run('tests', null)] }, 'still running'],
  ['a failed check', { checks: [run('tests', 'failure')] }, 'ended as failure'],
  ['a cancelled check', { checks: [run('tests', 'cancelled')] }, 'ended as cancelled'],
  ['a skipped check', { checks: [run('tests', 'skipped')] }, 'ended as skipped'],
  ['a conflict', { mergeable: false }, 'conflicts'],
  ['an unknown merge state', { mergeable: null }, 'still working out'],
  ['no review', { comments: [] }, 'needs an independent review'],
])('%s waits', (_, change, reason) => {
  expect(reasonsFor(change)).toEqual([expect.stringContaining(reason)]);
});

test('the newest run of a check decides, whichever order GitHub lists them in', () => {
  const [failed, passed] = [run('tests', 'failure', 1), run('tests', 'success', 2)];
  expect(reasonsFor({ checks: [passed, failed] })).toEqual([]);
  const failedLater = [run('tests', 'failure', 3), passed];
  expect(reasonsFor({ checks: failedLater })).toHaveLength(1);
});

test('a check for some paths is needed only when they change', () => {
  const paths = ['app/a.swift'];
  expect(reasonsFor({ paths })).toEqual(['phone has not run on this commit']);
  expect(reasonsFor({ paths, checks: [run('tests'), run('phone')] })).toEqual([]);
});

test.each([
  ['red', [run('tests', 'failure')]],
  ['still being tested', [run('tests', null)]],
  ['untested', []],
  ['red in a check only some paths need', [run('tests'), run('phone', 'failure')]],
])('nothing merges while main is %s', (_, baseChecks) => {
  expect(reasonsFor({}, { baseChecks })).toHaveLength(1);
});

const MEND: Partial<PullRequest> = { body: 'Why.\r\nMends main: a clash', holdsBase: true };
const RED = [run('tests', 'failure')];

test('a repair tested in full on top of a failing main merges', () => {
  expect(reasonsFor(MEND, { baseChecks: RED })).toEqual([]);
});

test.each<[string, Partial<PullRequest>, CheckRun[]]>([
  ['does not say it mends main', { body: '' }, RED],
  ['was checked without main’s newest commit', { holdsBase: false }, RED],
  ['fails the same check', { checks: RED }, RED],
  ['has no review', { comments: [] }, RED],
  ['leaves another check red', {}, [...RED, run('phone', 'failure')]],
  ['meets a main still being tested', {}, [run('tests', null)]],
  ['meets a check that was dropped', {}, [run('tests', 'cancelled')]],
])('a repair waits if it %s', (_, change, baseChecks) => {
  expect(reasonsFor({ ...MEND, ...change }, { baseChecks })).not.toEqual([]);
});
