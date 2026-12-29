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
  /** The quantity less what came from spare food: what has to be on the list that is sent. */
  needed: number | null;
  /** What came from spare food, or null. */
  fromSpare: string | null;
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
  meals: MealShare[];
}

/** Food in the house that no meal needs. Its `id` is that of the line it was bought for. */
export interface SpareFood extends Portion {
  id: string;
  text: string;
  item: string;
  unit?: string;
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
  const given = portions.filter((portion) => portion !== null);
  // One of anything is enough of what nobody measures.
  if (quantity === undefined) return given.length > 0 ? 0 : 1;
  const short = given.reduce((left, portion) => left - (portion.quantity ?? 0), quantity);
  return short > NOTHING ? short : 0;
}

export const isInHouse = (line: MealLine): boolean => line.have || shortOf(line, line.held) === 0;

function stateOf(line: MealLine): BuyingState {
  if (isInHouse(line)) return 'have';
  return shortOf(line, line.held, line.sent) === 0 ? 'sent' : 'to-buy';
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
  needed: line.quantity === undefined ? null : shortOf(line, line.held),
  fromSpare: line.held && writePortion(line, line.held),
  state: stateOf(line),
  grownFrom: grownFrom(line),
  dishIds: line.dishIds,
});

const textOf = (lines: readonly MealLine[]): string | null => mergeAll(lines)?.text ?? null;

function mergeAll(lines: readonly MealLine[]): Merged | null {
  const [first, ...others] = lines;
  return first ? merge([first, ...others]) : null;
}

function toLine(
  id: string,
  claims: [Claim, ...Claim[]],
  spare: SpareFood | undefined,
): LineForMeals {
  const [first, ...others] = claims.map(({ line }) => line) as [MealLine, ...MealLine[]];
  const missing = [first, ...others].filter((line) => !isInHouse(line));
  const toBuy = missing.filter((line) => stateOf(line) === 'to-buy');
  const state = missing.length === 0 ? 'have' : toBuy.length === 0 ? 'sent' : 'to-buy';
  return {
    id,
    ...(mergeAll(missing.map((line) => without(line, line.held))) ?? merge([first, ...others])),
    state,
    onList: textOf(missing.flatMap(sentPart)),
    toSend: textOf(toBuy.map((line) => without(line, line.held, line.sent))),
    spare: state === 'to-buy' ? (spare?.text ?? null) : null,
    meals: claims.map(toShare),
  };
}

/**
 * One list for several meals. A line's amount is what is not in the house yet; once all of it is,
 * the whole amount. Lines are in the order the meals first ask for them.
 */
export function shoppingAcross(
  meals: readonly MealToBuy[],
  spare: readonly SpareFood[] = [],
): LineForMeals[] {
  const spareById = new Map(spare.map((food) => [food.id, food]));
  const byId = new Map<string, [Claim, ...Claim[]]>();
  for (const { plan, lines } of meals) {
    for (const line of lines) {
      const claims = byId.get(line.id);
      if (claims) claims.push({ plan, line });
      else byId.set(line.id, [{ plan, line }]);
    }
  }
  return [...byId].map(([id, claims]) => toLine(id, claims, spareById.get(id)));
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
    const quantity = Math.min(left, shortOf(line, line.held, line.sent));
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
    if (line.have) return [{ line, quantity: line.quantity ?? null }];
    return line.held ? [{ line, quantity: line.held.quantity }] : [];
  });
