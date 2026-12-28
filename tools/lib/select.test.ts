import { expect, test } from 'vitest';
import { CHECKS } from '../checks/index.ts';
import { toolConfig } from './config.ts';
import { selectChecks, type Gate } from './select.ts';

const gate: Gate = toolConfig('checks');
const all = Object.keys(gate.checks);
const select = (...paths: string[]) => selectChecks(gate, paths);

test('every check named by a rule exists, and every check without a command is written', () => {
  const named = [...gate.always, ...gate.rules.flatMap(({ checks }) => checks)];
  expect(named.filter((name) => !all.includes(name))).toEqual([]);
  const written = all.filter((name) => gate.checks[name]?.command === undefined);
  expect(written.sort()).toEqual(Object.keys(CHECKS).sort());
});

test('a docs change runs the quick checks only', () => {
  expect(select('docs/spec.md')).not.toContain('unit');
  expect(select('docs/spec.md')).toEqual(expect.arrayContaining(['secrets', 'privacy', 'links']));
});

test.each([
  ['packages/core/src/a.ts', ['unit', 'browser', 'structure']],
  ['packages/site/src/screens/a.tsx', ['browser', 'board']],
  ['packages/worker/api/a.ts', ['unit', 'secrets']],
  ['schemas/recipe.schema.json', ['data', 'compatibility']],
  ['recipes/a.json', ['data', 'privacy']],
])('%s needs at least %j', (path, checks) => {
  expect(select(path)).toEqual(expect.arrayContaining(checks));
});

test.each(['.github/workflows/checks.yml', 'tools/run-checks.ts', 'package-lock.json', 'new/x'])(
  '%s runs everything',
  (path) => {
    expect(select('docs/spec.md', path)).toEqual(all);
  },
);
