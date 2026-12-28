import { expect, test } from 'vitest';
import type { CheckRun } from '../merge/decide.ts';
import { readiness } from './ready.ts';

const run = (conclusion: string | null, id = 1): CheckRun => ({
  id,
  name: 'tests',
  status: conclusion ? 'completed' : 'in_progress',
  conclusion,
});

test('a commit whose checks passed is ready', () => {
  expect(readiness([run('success')], 'tests', [])).toEqual({ wait: null, refuse: null });
});

test.each([
  ['not run', []],
  ['running', [run(null)]],
  ['failed', [run('failure')]],
  ['failed since they passed', [run('success', 1), run('failure', 2)]],
])('a commit whose checks have %s waits', (_, checks) => {
  expect(readiness(checks, 'tests', []).wait).not.toBeNull();
});

test('nothing is deployed while a contract may still change freely', () => {
  expect(readiness([run('success')], 'tests', ['schemas/**']).refuse).not.toBeNull();
});
