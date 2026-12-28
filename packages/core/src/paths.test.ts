import { expect, test } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { valueAt, withValueAt } from './paths.ts';
import type { Recipe } from './types.ts';

const { 'example-roast': roast = {} as Recipe } = recipes;
const TARGET = 'steps/roast/probes/0/target';

test('items are found by id, by position, and a part by its recipe', () => {
  expect(valueAt(roast, TARGET)).toBe(75);
  expect(valueAt(roast, 'steps/2/probes/0/target')).toBe(75);
  expect(valueAt(roast, 'parts/example-butter')).toEqual({ recipe: 'example-butter' });
});

test.each(['steps/gone', 'steps/9', 'name/more', 'constructor', 'steps/length', 'nothing/here'])(
  '"%s" leads nowhere',
  (path) => {
    expect(valueAt(roast, path)).toBeUndefined();
  },
);

test('a change makes a new document and leaves the old one alone', () => {
  const before = JSON.stringify(roast);
  const after = withValueAt(roast, TARGET, 80);
  expect(after && valueAt(after, TARGET)).toBe(80);
  expect(JSON.stringify(roast)).toBe(before);
});

test('null removes an item or a field, and an object with a new id is added', () => {
  const ids = (recipe: Recipe | undefined) => recipe?.steps.map(({ id }) => id);
  expect(ids(withValueAt(roast, 'steps/crisp', null))).not.toContain('crisp');
  expect(withValueAt(roast, 'summary', null)).not.toHaveProperty('summary');
  const baste = { id: 'baste', text: 'Baste.', kind: 'action' };
  expect(ids(withValueAt(roast, 'steps/baste', baste))?.at(-1)).toBe('baste');
});

test.each([
  ['steps/gone/text', 'x'],
  ['steps/gone', null],
  ['steps/one', { id: 'other' }],
  ['name/first', 'x'],
])('changing "%s" to %j is refused', (path, value) => {
  expect(withValueAt(roast, path, value)).toBeUndefined();
});
