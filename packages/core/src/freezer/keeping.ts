/** How long frozen food stays at its best, and so what to use first. */
import table from '../data/freezer-keeping.json' with { type: 'json' };
import { addDays, addMonths, startOfMonth } from './days.ts';
import type { Frozen, FrozenThing, Keeping, KeepingState, RoughlyFrozen } from './types.ts';

interface FreezerKind {
  label: string;
  /** How long it stays at its best, in months. */
  months: number;
  /** Only needs heating, so no recipe is looked for. */
  isMeal?: boolean;
  /** Does not have to be defrosted first. */
  cooksFromFrozen?: boolean;
  source: string;
}

export const FREEZER_KINDS: Readonly<Record<string, FreezerKind>> = table.kinds;

const ROUGHLY: Readonly<Record<RoughlyFrozen, (today: string) => Frozen>> = {
  'this-month': (today) => ({ from: startOfMonth(today), to: today }),
  'few-months': (today) => ({ from: addMonths(today, -6), to: addMonths(today, -1) }),
  'over-six-months': (today) => ({ from: null, to: addMonths(today, -6) }),
};

/** Turns a rough answer into days, once, so that it goes on ageing afterwards. */
export const roughlyFrozen = (answer: RoughlyFrozen, today: string): Frozen =>
  ROUGHLY[answer](today);

const NOT_KNOWN: Keeping = { state: 'not-known', bestBy: null };

export function keepingOf(
  thing: Pick<FrozenThing, 'kind' | 'frozen' | 'bestBefore'>,
  today: string,
): Keeping {
  const { kind, frozen, bestBefore } = thing;
  const range = bestBefore ? { from: bestBefore, to: bestBefore } : bestRange(kind, frozen);
  if (!range) return NOT_KNOWN;
  if (range.to < today) return { state: 'past-best', bestBy: range.from };
  const isSoon = range.from === null || range.from <= addDays(today, table.soonWithinDays);
  return { state: isSoon ? 'soon' : 'later', bestBy: range.from };
}

/** The earliest and latest day it can be at its best until. */
function bestRange(kind: string | null, frozen: Frozen | null): Frozen | null {
  const known = kind !== null && Object.hasOwn(FREEZER_KINDS, kind) ? FREEZER_KINDS[kind] : null;
  if (!known || !frozen) return null;
  const { months } = known;
  return {
    from: frozen.from && addMonths(frozen.from, months),
    to: addMonths(frozen.to, months),
  };
}

/** What cannot be judged comes last, in a group of its own, and is never passed off as fresh. */
const ORDER: readonly KeepingState[] = ['past-best', 'soon', 'later', 'not-known'];

export interface Kept<T extends FrozenThing> {
  thing: T;
  keeping: Keeping;
}

/** What to use first comes first. Things alike in that are in order of name. */
export function useFirst<T extends FrozenThing>(things: readonly T[], today: string): Kept<T>[] {
  const known = things.map((thing) => ({ thing, keeping: keepingOf(thing, today) }));
  return known.sort(
    (one, other) =>
      ORDER.indexOf(one.keeping.state) - ORDER.indexOf(other.keeping.state) ||
      // No earliest day means it may be the oldest of all.
      (one.keeping.bestBy ?? '').localeCompare(other.keeping.bestBy ?? '') ||
      one.thing.name.localeCompare(other.thing.name),
  );
}
