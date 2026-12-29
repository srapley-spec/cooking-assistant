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

const FILE = 'tests/features/F3.md';
const F3 = '# F3: Others\n\nAsked for: Someone\n\n- `a.test.ts#counts things`\n';

test('a feature may have a file of its own, whose tests must exist too', () => {
  const own = { ...files, [FILE]: F3 };
  expect(featuresCheck(inventRepository({ files: own, base }))).toEqual([]);
  const wrong = { ...own, [FILE]: F3.replace('counts', 'loses') };
  expect(featuresCheck(inventRepository({ files: wrong, base }))).toMatchObject([{ path: FILE }]);
});

test('deleting the file of a feature, or a test in it, needs approval', () => {
  const was = { ...base, [FILE]: F3 };
  const unlisted = { ...files, [FILE]: F3.replace(/- .*/, 'None yet.') };
  const messages = ['Removes feature: F3 — Sam approved 2027-01-02'];
  expect(featuresCheck(inventRepository({ files, base: was }))).toHaveLength(1);
  expect(featuresCheck(inventRepository({ files: unlisted, base: was }))).toHaveLength(1);
  expect(featuresCheck(inventRepository({ files, base: was, messages }))).toEqual([]);
});

test('moving a feature from the table to its file loses nothing', () => {
  const file = '# F1: Things\n\nAsked for: Someone\n\n- `a.test.ts#counts things`\n';
  const moved = { 'tests/features/F1.md': file, 'a.test.ts': files['a.test.ts'] };
  const onlyF1 = { [REGISTER]: register(F1) };
  expect(featuresCheck(inventRepository({ files: moved, base: onlyF1 }))).toEqual([]);
  const short = { ...moved, 'tests/features/F1.md': file.replace(/- .*/, 'None yet.') };
  expect(featuresCheck(inventRepository({ files: short, base: onlyF1 }))).toHaveLength(1);
});

test('the file of a feature names it, and who asked', () => {
  for (const text of ['# Others\n\nAsked for: Someone\n', '# F4: Others\n', '# F3: Others\n']) {
    const own = { ...files, [FILE]: text };
    expect(featuresCheck(inventRepository({ files: own }))).toHaveLength(1);
  }
  const misnamed = { ...files, 'tests/features/others.md': F3, 'tests/features/README.md': 'How' };
  expect(featuresCheck(inventRepository({ files: misnamed }))).toHaveLength(1);
});

test('a feature in the table and in a file has the tests of both', () => {
  const file = '# F2: More\n\nAsked for: Someone\n\n- `a.test.ts#counts things`\n';
  const both = { ...files, 'tests/features/F2.md': file };
  expect(featuresCheck(inventRepository({ files: both, base: both }))).toEqual([]);
  const short = { ...both, 'tests/features/F2.md': file.replace(/- .*/, 'None yet.') };
  expect(featuresCheck(inventRepository({ files: short, base: both }))).toHaveLength(1);
});

test('a test written where it would not be read fails', () => {
  for (const line of ['* `a.test.ts#counts things`', '- one\n  `a.test.ts#counts things`']) {
    const own = { ...files, [FILE]: F3.replace(/- .*/, line) };
    expect(featuresCheck(inventRepository({ files: own }))).toMatchObject([{ path: FILE }]);
  }
});

test('a feature without an id keeps its tests when it is given one', () => {
  const unnamed = { [REGISTER]: register(F1, '| — | Others | Someone | `a.test.ts` |') };
  const file = '# F3: Others\n\nAsked for: Someone\n\n- `a.test.ts`\n';
  const named = { ...files, [FILE]: file };
  expect(featuresCheck(inventRepository({ files: named, base: unnamed }))).toEqual([]);
  const short = { ...named, [FILE]: file.replace(/- .*/, 'None yet.') };
  expect(featuresCheck(inventRepository({ files: short, base: unnamed }))).toHaveLength(1);
});
