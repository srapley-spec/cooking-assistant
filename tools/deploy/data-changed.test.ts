import { expect, test } from 'vitest';
import { GitHub, type WorkflowRun } from '../merge/github.ts';
import { deployIsDue } from './data-changed.ts';

const PUSH = '2026-01-01T12:00:00Z';
const BEFORE = '2026-01-01T11:59:59Z';
const AFTER = '2026-01-01T12:00:01Z';
const run = (startedAt: string, conclusion: string | null): WorkflowRun => ({
  startedAt,
  conclusion,
});

test.each([
  ['nothing was ever deployed', []],
  ['the last deploy began before the push', [run(BEFORE, 'success')]],
  ['the deploy since was skipped', [run(AFTER, 'skipped'), run(BEFORE, 'success')]],
  ['the deploy since was cancelled', [run(AFTER, 'cancelled')]],
])('a deploy is due when %s', (_, runs) => {
  expect(deployIsDue(PUSH, runs)).toBe(true);
});

test.each([
  ['has finished', 'success'],
  ['is still going', null],
  ['failed, so data that cannot be built is not tried for ever', 'failure'],
])('none is due when the deploy since the push %s', (_, conclusion) => {
  expect(deployIsDue(PUSH, [run(AFTER, conclusion)])).toBe(false);
  expect(deployIsDue(PUSH, [run(PUSH, conclusion)])).toBe(false);
});

test('GitHub says when a repository was pushed to and when each deploy began', async () => {
  const answers: Record<string, unknown> = {
    'https://api.test/repos/o/data': { pushed_at: PUSH },
    'https://api.test/repos/o/data/actions/workflows/deploy.yml/runs?per_page=100': {
      workflow_runs: [{ run_started_at: AFTER, conclusion: 'success', id: 1 }],
    },
  };
  const fetch = (input: string | URL | Request) =>
    Promise.resolve(Response.json(answers[input as string] ?? {}));
  const github = new GitHub({ repository: 'o/data', token: 't', api: 'https://api.test', fetch });
  expect(await github.lastPush()).toBe(PUSH);
  expect(await github.newestRuns('deploy.yml')).toEqual([run(AFTER, 'success')]);
});
