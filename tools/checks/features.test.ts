import { expect, test } from 'vitest';
import { inventRepository } from '../lib/invented-repository.ts';
import { featuresCheck } from './features.ts';

const REGISTER = 'docs/features.md';
const register = (...rows: string[]) =>
  ['| Id | Feature | Asked for | Proving tests |', '|---|---|---|---|', ...rows].join('\n');
const F1 = '| F1 | Things | Someone | `a.test.ts#counts things` |';
const F2 = '| F2 | More | Someone | none yet |';
const files = { [REGISTER]: register(F1, F2), 'a.test.ts': "test('counts things')" };
const base = { [REGISTER]: register(F1, F2) };

test('a register whose tests exist passes', () => {
  expect(featuresCheck(inventRepository({ files, base }))).toEqual([]);
});

test('renaming or deleting a listed test fails', () => {
  const renamed = { ...files, 'a.test.ts': "test('counts')" };
  const deleted = { [REGISTER]: files[REGISTER] };
  expect(featuresCheck(inventRepository({ files: renamed }))).toHaveLength(1);
  expect(featuresCheck(inventRepository({ files: deleted }))).toHaveLength(1);
});

test('taking a test or a feature out of the register needs approval', () => {
  const unlisted = { [REGISTER]: register('| F1 | Things | Someone | none yet |', F2) };
  const removed = { [REGISTER]: register(F2) };
  const messages = ['Removes feature: F1 — Sam approved 2027-01-02'];
  expect(featuresCheck(inventRepository({ files: unlisted, base }))).toHaveLength(1);
  expect(featuresCheck(inventRepository({ files: removed, base }))).toHaveLength(1);
  expect(featuresCheck(inventRepository({ files: removed, base, messages }))).toEqual([]);
});

test('a missing register fails', () => {
  expect(featuresCheck(inventRepository({}))).toHaveLength(1);
});
