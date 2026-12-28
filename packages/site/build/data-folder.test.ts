import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { readDataFolder } from './data-folder.ts';

const EXAMPLES = fileURLToPath(new URL('../../../tests/fixtures', import.meta.url));

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'data-'));
  cpSync(EXAMPLES, folder, { recursive: true });
});
afterEach(() => rmSync(folder, { recursive: true }));

function change(path: string, over: object): void {
  const file = join(folder, path);
  const json = JSON.parse(readFileSync(file, 'utf8')) as object;
  writeFileSync(file, JSON.stringify({ ...json, ...over }));
}

test('the examples are fit to publish', () => {
  expect(Object.keys(readDataFolder(folder).recipes)).toContain('example-soup');
});

test('a folder with no recipes stops the build', () => {
  expect(() => readDataFolder('/nowhere')).toThrow('DATA_DIR');
});

test.each([
  [
    'a link that is not a web address',
    'recipes/example-soup.json',
    { source: { title: 'x', url: 'javascript:alert(1)' } },
  ],
  ['a part that does not exist', 'recipes/example-soup.json', { parts: [{ recipe: 'missing' }] }],
  [
    'a menu of dishes that do not exist',
    'menus/example-lunch.json',
    { courses: [{ id: 'c', name: 'C', dishes: ['missing'] }] },
  ],
  ['a field nobody knows in a cook record', 'cooks/example-lunch-cook.json', { who: 'x' }],
  ['an id that is not the file name', 'recipes/example-butter.json', { id: 'other' }],
])('%s stops the build and names the file', (_, path, over) => {
  change(path, over);
  expect(() => readDataFolder(folder)).toThrow(path);
});

test('a file that is not JSON stops the build and names the file', () => {
  writeFileSync(join(folder, 'recipes/example-soup.json'), '{');
  expect(() => readDataFolder(folder)).toThrow('recipes/example-soup.json');
});
