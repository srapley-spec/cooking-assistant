/** Meals using what is in the freezer instead of buying it. */
import { writeQuantity } from '../shopping/quantity.ts';
import type { Eating } from '../people/needs.ts';
import type { Portion } from '../shopping/across-meals.ts';
import plain from '../data/plain-words.json' with { type: 'json' };
import { says, saysOnly } from '../people/words.ts';
import { checksFor, type FrozenCheck } from './needs.ts';
import { useFirst } from './keeping.ts';
import { isCooking } from './recipes-using.ts';
import type { FrozenAmount, StoredFrozenThing } from './types.ts';

/** What a meal is keeping of something frozen, for one line of its shopping. */
export interface KeptFrozen extends Portion {
  plan: string;
  line: string;
  /** The id of what is in the freezer. */
  thing: string;
  /** The line's unit. A `quantity` of null means all of the thing. */
  unit: string | null;
}

/** Something frozen that would do for a line of shopping. */
export interface FrozenOffer {
  /** The id of what is in the freezer. */
  thing: string;
  /** What is there and not kept already: "Peas, 500 g". */
  text: string;
  /** Whether it can be set against the line. "1 big bag" cannot, so a person has to say. */
  isMeasured: boolean;
  /** What a person has to check on it first, for somebody eating. Left out when there is nothing. */
  checks?: FrozenCheck[];
}

/** What a line of shopping asks for. */
interface Asked {
  item: string;
  unit?: string | undefined;
  quantity?: number | undefined;
}

export const SMALL_UNITS: Readonly<Record<string, { unit: string; holds: number }>> = {
  kg: { unit: 'g', holds: 1000 },
  l: { unit: 'ml', holds: 1000 },
};
const inSmall = (unit: string) => SMALL_UNITS[unit] ?? { unit, holds: 1 };

/** A quantity in the line's own unit, or null where the two cannot be compared. */
function inUnitOf(line: Asked, { quantity, unit }: FrozenAmount): number | null {
  if (line.quantity === undefined) return null;
  if (line.unit === undefined) {
    // "8 thighs" are counted, and so are the chicken thighs a recipe asks for.
    return unit === undefined || says(line.item, unit) ? quantity : null;
  }
  if (unit === undefined) return null;
  const [from, to] = [inSmall(unit), inSmall(line.unit)];
  return from.unit === to.unit ? (quantity * from.holds) / to.holds : null;
}

/**
 * How much of something no meal is keeping, in the line's unit. `all` where it cannot be compared
 * with the line and nobody keeps any, and zero where nothing is left to offer.
 */
export function freeFor(
  line: Asked,
  { id, amount }: Pick<StoredFrozenThing, 'id' | 'amount'>,
  kept: readonly KeptFrozen[],
): number | 'all' {
  const taken = kept.filter(({ thing }) => thing === id);
  const there = amount && inUnitOf(line, amount);
  if (there === null) return taken.length === 0 ? 'all' : 0;
  return taken.reduce((left, { quantity, unit }) => {
    const one = quantity === null ? null : inUnitOf(line, { quantity, unit: unit ?? undefined });
    // Something kept that cannot be compared may be all of it.
    return one === null ? 0 : Math.max(0, left - one);
  }, there);
}

const inWords = (name: string, quantity: number, unit: string | undefined): string =>
  `${name}, ${[writeQuantity(quantity, unit), unit].filter(Boolean).join(' ')}`;

function toOffer(
  line: Asked,
  thing: StoredFrozenThing,
  kept: readonly KeptFrozen[],
): FrozenOffer | null {
  const { id, name, amount } = thing;
  const free = freeFor(line, thing, kept);
  if (free === 0) return null;
  if (free !== 'all') return { thing: id, text: inWords(name, free, line.unit), isMeasured: true };
  const text = amount ? inWords(name, amount.quantity, amount.unit) : name;
  return { thing: id, text, isMeasured: false };
}

/**
 * Whether something frozen is what the line asks for, by the words of both. Any word it has no
 * place for refuses it: bread is not gluten-free bread, nor milk oat milk. A miss costs a purchase,
 * and the wrong one could make somebody ill.
 */
export const isFor = ({ item }: Asked, thing: StoredFrozenThing): boolean =>
  isCooking(thing) && saysOnly(item, thing.name, plain.words);

interface Known {
  kept: readonly KeptFrozen[];
  today: string;
  /** Who is eating at the meals that still need it. */
  meals?: readonly Eating[];
}

/** The one to use first of all that would do, or null. */
export function frozenFor(
  line: Asked,
  things: readonly StoredFrozenThing[],
  { kept, today, meals = [] }: Known,
): FrozenOffer | null {
  const alike = things.filter((thing) => isFor(line, thing));
  for (const { thing } of useFirst(alike, today)) {
    const offer = toOffer(line, thing, kept);
    const checks = checksFor(thing, meals);
    if (offer && checks) return { ...offer, ...(checks.length > 0 && { checks }) };
  }
  return null;
}

/** What a meal is keeping for one line, from everything it takes there. Null when it keeps none. */
export function keptFor(line: Asked, kept: readonly Portion[]): Portion | null {
  if (kept.length === 0) return null;
  // Somebody said that all of something was enough, so it is, however much is needed now.
  if (kept.some(({ quantity }) => quantity === null)) return { quantity: line.quantity ?? null };
  return { quantity: kept.reduce((sum, { quantity }) => sum + (quantity ?? 0), 0) };
}
