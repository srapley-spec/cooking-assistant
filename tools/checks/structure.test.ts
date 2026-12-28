import { expect, test } from 'vitest';
import { inventRepository } from '../lib/invented-repository.ts';
import { structureCheck } from './structure.ts';

const check = structureCheck({
  maxLines: 3,
  source: ['src/**/*.ts'],
  generated: ['**/generated/**'],
  namesForbiddenIn: ['src/**/*.ts'],
  namesAllowedIn: ['**/*.test.ts'],
  namesComeFrom: ['data/*.json'],
});

const data = JSON.stringify({ id: 'plum-tart', name: 'Plum tart', equipment: ['big-oven'] });

test('a file at the limit passes and one line more fails', () => {
  const files = { 'src/a.ts': '1\n2\n3\n', 'src/b.ts': '1\n2\n3\n4\n' };
  expect(check(inventRepository({ files }))).toEqual([
    { path: 'src/b.ts', message: '4 lines; the limit is 3. Split it by job.' },
  ]);
});

test.each(["'plum-tart'", '// Plum Tart', "x === 'big-oven'"])('%s in code fails', (code) => {
  const files = { 'data/a.json': data, 'src/a.ts': `ok\n${code}` };
  expect(check(inventRepository({ files }))).toMatchObject([{ path: 'src/a.ts', line: 2 }]);
});

test('longer words, test files and generated files are left alone', () => {
  const files = {
    'data/a.json': data,
    'src/a.ts': "'big-oven-glove'",
    'src/generated/a.ts': "1\n2\n3\n'big-oven'",
    'src/a.test.ts': "'big-oven'",
  };
  expect(check(inventRepository({ files }))).toEqual([]);
});
