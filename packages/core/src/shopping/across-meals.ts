import { merge, type Merged } from './merge.ts';
import { writeAmount } from './quantity.ts';
import type { ShoppingLine } from './shopping-list.ts';

/** How far something has got: still to buy, on the list that was sent, or in the house. */
export type BuyingState = 'to-buy' | 'sent' | 'have';

/** What was sent to the shopping list for one meal. `quantity` is null for "to taste". */
export interface Sent {
  quantity: number | null;
}

/** One meal's line, with what has been said about it. */
export interface MealLine extends ShoppingLine {
  have: boolean;
  /** Null until it has been sent. */
  sent: Sent | null;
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
  state: BuyingState;
  /** What was sent, when the meal has changed since and now needs more. Otherwise null. */
  grownFrom: string | null;
  dishIds: string[];
}

export interface LineForMeals extends Merged {
  id: string;
  state: BuyingState;
  /** What to add to the list that was sent, or null when nothing is missing from it. */
  toSend: string | null;
  meals: MealShare[];
}

export interface BuyingProgress {
  total: number;
  sent: number;
  have: number;
}

interface Claim {
  plan: string;
  line: MealLine;
}

const isEnough = ({ quantity }: MealLine, sent: Sent): boolean =>
  quantity === undefined || (sent.quantity ?? 0) >= quantity;

function stateOf(line: MealLine): BuyingState {
  if (line.have) return 'have';
  return line.sent && isEnough(line, line.sent) ? 'sent' : 'to-buy';
}

/** The part of a line that has not been sent. */
const unsent = (line: MealLine): MealLine =>
  line.quantity === undefined
    ? line
    : { ...line, quantity: line.quantity - (line.sent?.quantity ?? 0) };

function grownFrom(line: MealLine): string | null {
  const { item, unit, sent } = line;
  if (!sent || sent.quantity === null || stateOf(line) !== 'to-buy') return null;
  return writeAmount({ item, unit, quantity: sent.quantity });
}

const toShare = ({ plan, line }: Claim): MealShare => ({
  plan,
  text: line.text,
  quantity: line.quantity ?? null,
  state: stateOf(line),
  grownFrom: grownFrom(line),
  dishIds: line.dishIds,
});

function mergeAll(lines: readonly MealLine[]): Merged | null {
  const [first, ...others] = lines;
  return first ? merge([first, ...others]) : null;
}

function toLine(id: string, claims: [Claim, ...Claim[]]): LineForMeals {
  const [first, ...others] = claims.map(({ line }) => line) as [MealLine, ...MealLine[]];
  const missing = [first, ...others].filter(({ have }) => !have);
  const toBuy = missing.filter((line) => stateOf(line) === 'to-buy');
  const state = missing.length === 0 ? 'have' : toBuy.length === 0 ? 'sent' : 'to-buy';
  return {
    id,
    ...(mergeAll(missing) ?? merge([first, ...others])),
    state,
    toSend: mergeAll(toBuy.map(unsent))?.text ?? null,
    meals: claims.map(toShare),
  };
}

/**
 * One list for several meals. A line's amount is what is not in the house yet; once all of it is,
 * the whole amount. Lines are in the order the meals first ask for them.
 */
export function shoppingAcross(meals: readonly MealToBuy[]): LineForMeals[] {
  const byId = new Map<string, [Claim, ...Claim[]]>();
  for (const { plan, lines } of meals) {
    for (const line of lines) {
      const claims = byId.get(line.id);
      if (claims) claims.push({ plan, line });
      else byId.set(line.id, [{ plan, line }]);
    }
  }
  return [...byId].map(([id, claims]) => toLine(id, claims));
}

/** How much of one meal's food has been dealt with. */
export function buyingProgress(lines: readonly MealLine[]): BuyingProgress {
  const states = lines.map(stateOf);
  const count = (wanted: BuyingState) => states.filter((state) => state === wanted).length;
  return { total: states.length, sent: count('sent'), have: count('have') };
}
