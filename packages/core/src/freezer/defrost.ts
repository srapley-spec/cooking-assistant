/** Taking out of the freezer what a meal is keeping there, in time for it to defrost in the fridge. */
import table from '../data/freezer-keeping.json' with { type: 'json' };
import type { ExtraRow } from '../types.ts';
import { SMALL_UNITS } from './for-meals.ts';
import type { KeptFrozen } from './for-meals.ts';
import { FREEZER_KINDS } from './keeping.ts';
import type { FrozenAmount, StoredFrozenThing } from './types.ts';

const HOURS_IN_A_DAY = 24;
const GRAMS_IN_A_KILO = 1000;

/** Null where it was counted, or nobody said. */
function kilosOf({ quantity, unit = '' }: FrozenAmount): number | null {
  const grams = unit === 'g' ? quantity : quantity * (SMALL_UNITS[unit]?.holds ?? 0);
  const isWeight = unit === 'g' || SMALL_UNITS[unit]?.unit === 'g';
  return isWeight ? grams / GRAMS_IN_A_KILO : null;
}

/** How many days before it has to come out. Never less than one, so that it has a whole night. */
function daysToDefrost(amount: FrozenAmount | null): number {
  const kilos = amount && kilosOf(amount);
  return Math.max(1, Math.ceil(((kilos ?? 0) * table.defrosting.hoursPerKg) / HOURS_IN_A_DAY));
}

/** Something whose kind nobody said is defrosted, because it could be meat. */
const isDefrosted = ({ kind }: StoredFrozenThing): boolean =>
  !(kind !== null && FREEZER_KINDS[kind]?.cooksFromFrozen);

function textFor({ name, amount }: StoredFrozenThing): string {
  const move = `Move this from the freezer to the fridge to defrost: ${name}`;
  const days = daysToDefrost(amount);
  return days === 1 ? move : `${move}. It is big, so do it ${days} days before`;
}

/** One row for each thing one meal is keeping, however many of its lines use it. */
export function defrostRows(
  kept: readonly Pick<KeptFrozen, 'thing'>[],
  things: readonly StoredFrozenThing[],
): ExtraRow[] {
  const wanted = new Set(kept.map(({ thing }) => thing));
  return things
    .filter((thing) => wanted.has(thing.id) && isDefrosted(thing))
    .map((thing) => ({
      id: `defrost-${thing.id}`,
      text: textFor(thing),
      minutes: table.defrosting.minutesToMove,
      anchor: { to: 'day-before' },
    }));
}
