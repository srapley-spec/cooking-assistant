/** One probe is never left in two foods that are waited for at the same time. */
import { expect, test } from 'vitest';
import { cooking, food, probe } from '../test/cooking.ts';

const BEEF = probe(2, 'Beef', 38);
const inBeef = { stepId: 'beef', label: 'Beef' };

test('food waited for again does not share its probe with a dish that overlaps it', () => {
  const late = food('late', [30, 100], probe(3, 'Late', 50));
  const cook = cooking(food('beef', [0, 90], BEEF), late);
  cook.send({ 2: 39 });
  expect(cook.isReady('beef')).toBe(true);
  cook.move(3, inBeef);
  expect(cook.isReady('beef')).toBe(false);
  expect(cook.probesIn('beef')).toEqual([3]);
  expect(cook.probesIn('late')).not.toContain(3);
});

test('nor does one that overlaps it when the probe left in it is hot already', () => {
  const both = food('bird', [0, 50], probe(1, 'Breast', 70), probe(2, 'Thigh', 75));
  const cook = cooking({ ...both, allProbes: true }, food('beef', [40, 100], probe(3, 'Beef', 38)));
  cook.send({ 1: 71, 2: 76 });
  expect(cook.isReady('bird')).toBe(true);
  cook.move(3, { stepId: 'bird', label: 'Thigh' });
  expect(cook.probesIn('bird')).toEqual([1, 3]);
  expect(cook.probesIn('beef')).toEqual([2]);
  cook.wait(40);
  cook.send({ 1: 80, 3: 74 });
  expect(cook.isReady('beef')).toBe(false);
});

test('food waited for again gives up a probe that has since gone into something else', () => {
  const both = food('bird', [0, 50], probe(1, 'Breast', 70), probe(2, 'Thigh', 75));
  const cook = cooking({ ...both, allProbes: true }, food('beef', [0, 100], probe(3, 'Beef', 38)));
  cook.send({ 1: 71, 2: 76, 3: 8 });
  cook.move(1, inBeef);
  expect(cook.probesIn('bird')).toEqual([1, 2]);
  cook.move(4, { stepId: 'bird', label: 'Thigh' });
  expect(cook.probesIn('beef')).toEqual([1]);
  expect(cook.probesIn('bird')).toEqual([4]);
  expect(cook.step('bird')?.places).toContainEqual({ label: 'Breast', target: 70, emptied: true });
});

test('moving any probe anywhere never leaves one in two foods that are waited for together', () => {
  // The same numbers every time, so that a failure can be run again.
  let seed = 7;
  const pick = (count: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % count;
  };
  const NAMES = ['a', 'b', 'c', 'd'];
  for (let round = 0; round < 150; round += 1) {
    const cook = cooking(
      ...NAMES.map((id, index) => {
        const from = index * 25;
        const parts = [
          probe(1 + index, `${id} one`, 60),
          probe(1 + ((index + 2) % 4), `${id} two`, 65),
        ];
        return { ...food(id, [from, from + 24], ...parts), allProbes: pick(2) === 0 };
      }),
    );
    for (let move = 0; move < 4; move += 1) {
      cook.wait(pick(12));
      cook.send({ 1: 40 + pick(40), 2: 40 + pick(40), 3: 40 + pick(40), 4: 40 + pick(40) });
      const before = new Set(cook.shared());
      const stepId = NAMES[pick(4)] ?? 'a';
      const label = `${stepId} ${pick(2) === 0 ? 'one' : 'two'}`;
      cook.move(1 + pick(4), pick(6) === 0 ? null : { stepId, label });
      expect(cook.shared().filter((one) => !before.has(one))).toEqual([]);
    }
  }
});

test('two foods the plan itself gave one probe are left as they are when another is moved', () => {
  const cook = cooking(
    food('one', [0, 60], probe(1, 'One', 60)),
    food('two', [30, 90], probe(1, 'Two', 60)),
    food('beef', [0, 60], BEEF),
  );
  cook.move(3, inBeef);
  expect([cook.probesIn('one'), cook.probesIn('two'), cook.probesIn('beef')]).toEqual([
    [1],
    [1],
    [3],
  ]);
});
