import { afterEach, expect, test, vi } from 'vitest';
import meal from '../config/meal.json';
import type { KeyValueStorage } from '../live/kept.ts';
import { KeptDrafts, type Entered } from './kept-drafts.ts';

const HOUR = 3_600_000;
const entered = { draft: { headCount: 5 }, revision: 2 } as Entered;
const planned = { menu: 'example-lunch', plan: 'example-1' };
const unplanned = { menu: 'example-lunch', plan: undefined };

function storage(): KeyValueStorage {
  const held = new Map<string, string>();
  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
  };
}
afterEach(() => vi.useRealTimers());

test('choices are kept for one meal, across a page load, until they are saved', () => {
  const device = storage();
  new KeptDrafts(device).write(planned, entered);
  const later = new KeptDrafts(device);
  expect(later.read(planned)).toMatchObject(entered);
  expect(later.has('example-1')).toBe(true);
  expect(later.read(unplanned)).toBeNull();
  later.forget(planned);
  expect(later.has('example-1')).toBe(false);
});

test('once part of it is saved, what is kept belongs to the new plan and to no other', () => {
  const drafts = new KeptDrafts(storage());
  drafts.write(unplanned, entered);
  drafts.move(unplanned, planned, { ...entered, revision: 3 });
  expect(drafts.read(unplanned)).toBeNull();
  expect(drafts.read(planned)).toMatchObject({ revision: 3 });
  drafts.move(planned, planned, { ...entered, revision: 4 });
  expect(drafts.read(planned)).toMatchObject({ revision: 4 });
});

test('choices nobody came back to are dropped, and signing out drops them all', () => {
  vi.useFakeTimers();
  const drafts = new KeptDrafts(storage());
  drafts.write(unplanned, entered);
  vi.advanceTimersByTime((meal.keepDraftHours + 1) * HOUR);
  expect(drafts.read(unplanned)).toBeNull();
  drafts.write(unplanned, entered);
  drafts.clear();
  expect(drafts.read(unplanned)).toBeNull();
});
