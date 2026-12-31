import type { CupboardFind } from '../cupboard/cupboard.ts';
import type { FrozenOffer } from '../freezer/for-meals.ts';
import { checksFor, type FrozenCheck } from '../freezer/needs.ts';
import type { Eating } from '../people/needs.ts';
import { merge, type Merged } from './merge.ts';
import { writeAmount } from './quantity.ts';
import type { ShoppingLine } from './shopping-list.ts';

/** How far something has got: still to buy, on the list that was sent, or in the house. */
export type BuyingState = 'to-buy' | 'sent' | 'have';

/** Some of a thing, in the unit its line is in. `quantity` is null for "to taste". */
export interface Portion {
  quantity: number | null;
}

/** One meal's line, with what has been said about it. */
export interface MealLine extends ShoppingLine {
  have: boolean;
  /** Null until it has been sent. */
  sent: Portion | null;
  /** What this meal took from spare food already in the house. Null when it took none. */
  held: Portion | null;
  /** What this meal is keeping from the freezer. Null when it keeps nothing. */
  frozen: Portion | null;
  /** Somebody looked in the cupboard for it, and it was not there or not enough. */
  notInCupboard?: boolean;
}

export interface MealToBuy {
  /** The plan's id. */
  plan: string;
  lines: readonly MealLine[];
}

/** What one meal wants of something. */
export interface MealShare {
  plan: string;
  text: string;
  /** Null when no recipe gives a number. */
  quantity: number | null;
  /** The quantity less what comes from spare food and the freezer: what has to be on the list that is sent. */
  needed: number | null;
  /** What came from spare food, or null. */
  fromSpare: string | null;
  /** What comes from the freezer, or null. */
  fromFreezer?: string | null;
  state: BuyingState;
  /** What was sent, when the meal has changed since and now needs more. Otherwise null. */
  grownFrom: string | null;
  dishIds: string[];
}

export interface LineForMeals extends Merged {
  id: string;
  state: BuyingState;
  /** What was sent for the meals that still wait for it, or null when nothing was. */
  onList: string | null;
  /** What to add to the list that was sent, or null when nothing is missing from it. */
  toSend: string | null;
  /** Spare food in the house that would do for some of what is still to buy, or null. */
  spare: string | null;
  /** What a person has to check on that spare food first, for somebody eating. Left out when there is nothing. */
  spareChecks?: FrozenCheck[];
  /** Something in the freezer that would do for some of what is still to buy, or null. */
  frozen?: FrozenOffer | null;
  /** What was seen in the cupboard that may do. Left out when there is nothing, or somebody has looked. */
  cupboard?: CupboardFind;
  meals: MealShare[];
}

/** Food in the house that no meal needs. Its `id` is that of the line it was bought for. */
export interface SpareFood extends Portion {
  id: string;
  text: string;
  item: string;
  unit?: string;
}

/** What the house has that nobody has said to use yet. */
export interface Offers {
  spare?: readonly SpareFood[];
  /** Who eats at the meals named. Spare food that one of them cannot have is not offered. */
  eating?: (plans: readonly string[]) => readonly Eating[];
  /** `plans` are the meals that still have it to buy. */
  frozenFor?: (line: ShoppingLine, plans: readonly string[]) => FrozenOffer | null;
  inCupboard?: (line: ShoppingLine, plans: readonly string[]) => CupboardFind | null;
}

export interface BuyingProgress {
  total: number;
  sent: number;
  have: number;
}

export interface Claim {
  plan: string;
  line: MealLine;
}

/** Smaller than anybody measures: what is left when fractions do not add up exactly. */
const NOTHING = 1e-6;

/** How much more of a line is needed after these. Zero when they are enough. */
function shortOf({ quantity }: MealLine, ...portions: (Portion | null)[]): number {
  const all = portions.filter((portion) => portion !== null);
  // One of anything is enough of what nobody measures.
  if (quantity === undefined) return all.length > 0 ? 0 : 1;
  const short = all.reduce((left, portion) => left - (portion.quantity ?? 0), quantity);
  return short > NOTHING ? short : 0;
}

/** What a meal has of a line without buying it. */
const given = ({ held, frozen }: MealLine): (Portion | null)[] => [held, frozen];

export const isInHouse = (line: MealLine): boolean =>
  line.have || shortOf(line, ...given(line)) === 0;

function stateOf(line: MealLine): BuyingState {
  if (isInHouse(line)) return 'have';
  return shortOf(line, ...given(line), line.sent) === 0 ? 'sent' : 'to-buy';
}

/** The part of a line that these do not cover. */
const without = (line: MealLine, ...portions: (Portion | null)[]): MealLine =>
  line.quantity === undefined ? line : { ...line, quantity: shortOf(line, ...portions) };

/** A portion of a line in words. */
const writePortion = ({ item, unit, amounts }: Merged, { quantity }: Portion): string =>
  writeAmount({ item, unit, amounts, ...(quantity === null ? {} : { quantity }) });

function grownFrom(line: MealLine): string | null {
  const { sent } = line;
  if (!sent || sent.quantity === null || stateOf(line) !== 'to-buy') return null;
  return writePortion(line, sent);
}

/** What was sent of a line, as a line of its own. */
const sentPart = (line: MealLine): MealLine[] => {
  const { sent } = line;
  if (!sent) return [];
  return [sent.quantity === null ? line : { ...line, quantity: sent.quantity }];
};

const toShare = ({ plan, line }: Claim): MealShare => ({
  plan,
  text: line.text,
  quantity: line.quantity ?? null,
  needed: line.quantity === undefined ? null : shortOf(line, ...given(line)),
  fromSpare: line.held && writePortion(line, line.held),
  fromFreezer: line.frozen && writePortion(line, line.frozen),
  state: stateOf(line),
  grownFrom: grownFrom(line),
  dishIds: line.dishIds,
});

const textOf = (lines: readonly MealLine[]): string | null => mergeAll(lines)?.text ?? null;

function mergeAll(lines: readonly MealLine[]): Merged | null {
  const [first, ...others] = lines;
  return first ? merge([first, ...others]) : null;
}

/** All that is known of spare food is what a recipe called it, so nothing here can say it is safe. */
function spareFor(line: MealLine, { spare = [], eating }: Offers, plans: readonly string[]) {
  const food = spare.find(({ id }) => id === line.id);
  const checks = food && checksFor({ id: food.id, name: food.item }, eating?.(plans) ?? []);
  if (!food || !checks) return { spare: null };
  return { spare: food.text, ...(checks.length > 0 && { spareChecks: checks }) };
}

const offered = (line: MealLine, offers: Offers, plans: readonly string[]) => ({
  ...spareFor(line, offers, plans),
  frozen: offers.frozenFor?.(line, plans) ?? null,
});

/** Once it is on the list that was sent, or somebody has looked, there is nothing to look for. */
function toLookFor(line: MealLine, toBuy: readonly MealLine[], offers: Offers, plans: string[]) {
  if (toBuy.length === 0 || toBuy.some(({ notInCupboard }) => notInCupboard)) return {};
  const cupboard = offers.inCupboard?.(line, plans);
  return cupboard ? { cupboard } : {};
}

function toLine(id: string, claims: [Claim, ...Claim[]], offers: Offers): LineForMeals {
  const [first, ...others] = claims.map(({ line }) => line) as [MealLine, ...MealLine[]];
  const missing = [first, ...others].filter((line) => !isInHouse(line));
  const toBuy = missing.filter((line) => stateOf(line) === 'to-buy');
  const plans = claims.filter(({ line }) => toBuy.includes(line)).map(({ plan }) => plan);
  const state = missing.length === 0 ? 'have' : toBuy.length === 0 ? 'sent' : 'to-buy';
  const onList = textOf(missing.flatMap(sentPart));
  return {
    id,
    ...(mergeAll(missing.map((line) => without(line, ...given(line)))) ??
      merge([first, ...others])),
    state,
    onList,
    toSend: textOf(toBuy.map((line) => without(line, ...given(line), line.sent))),
    ...(state === 'to-buy' ? offered(first, offers, plans) : { spare: null, frozen: null }),
    ...(onList === null && toLookFor(first, toBuy, offers, plans)),
    meals: claims.map(toShare),
  };
}

/**
 * One list for several meals. A line's amount is what is not in the house yet; once all of it is,
 * the whole amount. Lines are in the order the meals first ask for them.
 */
export function shoppingAcross(meals: readonly MealToBuy[], offers: Offers = {}): LineForMeals[] {
  const byId = new Map<string, [Claim, ...Claim[]]>();
  for (const { plan, lines } of meals) {
    for (const line of lines) {
      const claims = byId.get(line.id);
      if (claims) claims.push({ plan, line });
      else byId.set(line.id, [{ plan, line }]);
    }
  }
  return [...byId].map(([id, claims]) => toLine(id, claims, offers));
}

/** How much of one meal's food has been dealt with. */
export function buyingProgress(lines: readonly MealLine[]): BuyingProgress {
  const states = lines.map(stateOf);
  const count = (wanted: BuyingState) => states.filter((state) => state === wanted).length;
  return { total: states.length, sent: count('sent'), have: count('have') };
}

/** What each meal takes of some spare food, in the order given, until it is gone. */
export function shareSpare(
  spare: Portion,
  claims: readonly Claim[],
): (Portion & { plan: string })[] {
  let left = spare.quantity;
  const taken: (Portion & { plan: string })[] = [];
  for (const { plan, line } of claims) {
    if (stateOf(line) !== 'to-buy') continue;
    if (left === null) return [{ plan, quantity: null }];
    const quantity = Math.min(left, shortOf(line, ...given(line), line.sent));
    if (quantity <= NOTHING) break;
    taken.push({ plan, quantity });
    left -= quantity;
  }
  return taken;
}

/** What is still spare once these have been taken, or null when it is gone. */
export function leftOfSpare(spare: Portion, taken: readonly Portion[]): Portion | null {
  if (spare.quantity === null) return null;
  const left = taken.reduce((rest, { quantity }) => rest - (quantity ?? 0), spare.quantity);
  return left > NOTHING ? { quantity: left } : null;
}

/** What a meal leaves in the house if it is not cooked after all. */
export const leftBy = (lines: readonly MealLine[]): (Portion & { line: MealLine })[] =>
  lines.flatMap((line) => {
    // What it kept in the freezer is still in the freezer, and was never bought for it.
    const bought = shortOf(line, line.frozen);
    if (line.have && bought > 0)
      return [{ line, quantity: line.quantity === undefined ? null : bought }];
    return line.held ? [{ line, quantity: line.held.quantity }] : [];
  });
