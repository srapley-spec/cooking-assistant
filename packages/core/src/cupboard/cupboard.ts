/** What was seen in the cupboard: all of it, or what may do for a line of shopping. */
import words from '../data/cupboard-words.json' with { type: 'json' };
import plain from '../data/plain-words.json' with { type: 'json' };
import { checksFor, type FrozenCheck } from '../freezer/needs.ts';
import type { Eating } from '../people/needs.ts';
import { omit } from '../lookup.ts';
import { says, saysOnly } from '../people/words.ts';
import type { Cupboard, CupboardItem } from '../types.ts';

/** One thing to look for. */
export interface CupboardThing {
  /** "Bouillon, Example, 500ml, 2 of them" */
  text: string;
  /** As on the lid: a year, a month or a day. */
  dateOnLid?: string;
  /** The date on the lid is over. That says nothing about whether it is safe. */
  isDatePast: boolean;
  note?: string;
}

export interface CupboardFind {
  /** The day somebody last looked. Nobody knows what has been used since. */
  seenOn: string;
  things: CupboardThing[];
  /** What a person has to check on the packet, for somebody eating. Left out when there is nothing. */
  checks?: FrozenCheck[];
}

/** What a line of shopping asks for. */
interface Asked {
  item: string;
  unit?: string | undefined;
  amounts: readonly string[];
}

interface Known {
  /** The day it is, such as `2031-01-05`. */
  today: string;
  /** Who is eating at the meals that still need it. */
  meals?: readonly Eating[];
}

const HARMLESS = [...plain.words, ...words.harmless];

/** By the words of both, as for the freezer: any word that may matter refuses it. */
function isFor({ item, unit = '', amounts }: Asked, thing: CupboardItem): boolean {
  // Nobody is sure what it is, so it cannot be told to anybody as the thing they need.
  if (thing.unconfirmed !== undefined) return false;
  const wanted = [item, unit, ...amounts].join(', ');
  return [thing.name, ...(thing.alsoCalled ?? [])].some(
    (name) =>
      saysOnly(item, name, HARMLESS) &&
      !words.notDry.some((word) => says(wanted, word) && !says(name, word)),
  );
}

/** A year is over once the year is, and a month once the month is. */
const isOver = (dateOnLid: string | undefined, today: string): boolean =>
  dateOnLid !== undefined && dateOnLid < today.slice(0, dateOnLid.length);

function toThing({ name, brand, pack, count, dateOnLid, note }: CupboardItem, today: string) {
  const many = count !== undefined && count > 1 && `${count} of them`;
  return {
    text: [name, brand, pack, many].filter(Boolean).join(', '),
    ...(dateOnLid !== undefined && { dateOnLid }),
    isDatePast: isOver(dateOnLid, today),
    ...(note !== undefined && { note }),
  };
}

/** What to check on the packet, or null when anything written about it says that it will not do. */
function checksOn({ name, alsoCalled = [], note }: CupboardItem, meals: readonly Eating[]) {
  const others = [...alsoCalled, ...(note === undefined ? [] : [note])];
  const isRuledOut = others.some((text) => checksFor({ id: name, name: text }, meals) === null);
  return isRuledOut ? null : checksFor({ id: name, name }, meals);
}

export interface CupboardList {
  /** The day somebody last looked. */
  seenOn: string;
  things: (Omit<CupboardItem, 'kind' | 'unconfirmed'> & { isDatePast: boolean })[];
}

/**
 * All of it, for suggesting or writing something to cook. What nobody is sure of is left out, and
 * so is what its names or its note say somebody cannot have. The rest is still not checked.
 */
export const cupboardList = (
  { checkedOn, items }: Cupboard,
  { today, meals = [] }: Known,
): CupboardList => ({
  seenOn: checkedOn,
  things: items
    .filter((item) => item.unconfirmed === undefined && checksOn(item, meals) !== null)
    .map((item) => ({
      ...omit(item, ['kind', 'unconfirmed']),
      isDatePast: isOver(item.dateOnLid, today),
    })),
});

/** Everything that may do, or null. What its names or its note say somebody cannot have is left out. */
export function cupboardFor(
  line: Asked,
  { checkedOn, items }: Cupboard,
  { today, meals = [] }: Known,
): CupboardFind | null {
  const found = items
    .filter((item) => isFor(line, item))
    .flatMap((item) => {
      const checks = checksOn(item, meals);
      return checks ? [{ thing: toThing(item, today), checks }] : [];
    });
  if (found.length === 0) return null;
  const checks = found.flatMap((one) => one.checks);
  const different = [...new Map(checks.map((check) => [check.message, check])).values()];
  return {
    seenOn: checkedOn,
    things: found.map(({ thing }) => thing),
    ...(different.length > 0 && { checks: different }),
  };
}
