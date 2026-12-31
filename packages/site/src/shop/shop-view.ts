/** A shopping list in words: what to buy, what is on the list that was sent, what is in the house. */
import {
  type CupboardFind,
  type FrozenCheck,
  writeQuantity,
  type FrozenOffer,
  type LineForMeals,
  type MealsShopping,
  type MealShare,
  type SpareFood,
} from '@cooking-assistant/core';
import type { PlanLine, SentLine } from '../api/shopping.ts';
import type { LinkRowProps } from '../components/rows.tsx';
import { count } from '../format/words.ts';
import { ROUTES } from '../routes.ts';

export interface ShoppingRow {
  id: string;
  text: string;
  /** What it is for, and how it is sold. */
  detail: string;
  inHouse: boolean;
  /** What is on the list and what is still to add, when what was sent is not enough. */
  grown: string | null;
  /** Spare food that would do for some of it, in words. */
  spare: string | null;
  /** What has to be checked on it first, for somebody eating. */
  spareChecks: FrozenCheck[] | undefined;
  /** What came from spare food. */
  fromSpare: string | null;
  /** What is in the freezer that would do for some of it. */
  frozen: FrozenOffer | null;
  /** What meals are keeping in the freezer. */
  fromFreezer: LinkRowProps | null;
  /** What to look for in the cupboard before buying it. */
  cupboard: CupboardFind | null;
  /** No recipe says how much. */
  noAmount: boolean;
  /** The meals that need it. */
  plans: string[];
}

export interface ShoppingGroup {
  id: 'to-check' | 'to-buy' | 'on-list' | 'in-house';
  title: string;
  hint: string;
  rows: ShoppingRow[];
}

export interface ToSend {
  /** One reminder each. */
  texts: string[];
  /** What to say was sent, once it has been. */
  lines: SentLine[];
  label: string;
  /** What is left out until somebody has looked for it, in words. */
  notYet: string | null;
}

export interface ShoppingView {
  groups: ShoppingGroup[];
  toSend: ToSend;
  /** What a shop would bring home. Null when nothing is waiting to be bought. */
  bought: { lines: PlanLine[]; label: string } | null;
  spare: SpareFood[];
  isEmpty: boolean;
}

/** Says what a line is for: which meals, or which dishes of the one meal. */
export type SayFor = (line: LineForMeals) => string;

const joined = (words: (string | false | undefined)[]): string => words.filter(Boolean).join(' · ');

/** "For Sat lunch", or each meal with how much of it. `nameOf` says which meal. */
export const forMeals =
  (nameOf: (plan: string) => string): SayFor =>
  ({ meals, unit, state }) => {
    const [only, another] = meals;
    if (only && !another) return `For ${nameOf(only.plan)}`;
    const amount = ({ quantity }: MealShare) =>
      quantity === null
        ? ''
        : ` ${joined([writeQuantity(quantity, unit)])}${unit ? ` ${unit}` : ''}`;
    const isApart = (share: MealShare) => share.state === 'have' && state !== 'have';
    return meals
      .map((share) => nameOf(share.plan) + amount(share) + (isApart(share) ? ', in the house' : ''))
      .join(' · ');
  };

/** "For the soup and the roast", when there is only one meal. */
export const forDishes =
  (nameOf: (dish: string) => string): SayFor =>
  ({ meals }) =>
    `For ${[...new Set(meals.flatMap(({ dishIds }) => dishIds))].map(nameOf).join(', ')}`;

const isGrown = ({ onList, toSend }: LineForMeals): boolean => onList !== null && toSend !== null;

/** "From spare: 2 leeks." */
function cameFrom(where: string, taken: (string | null | undefined)[]): string | null {
  const some = taken.filter(Boolean);
  return some.length === 0 ? null : `From ${where}: ${some.join(', ')}.`;
}

function toFreezer(meals: readonly MealShare[]): LinkRowProps | null {
  const title = cameFrom(
    'the freezer',
    meals.map(({ fromFreezer }) => fromFreezer),
  );
  return title === null
    ? null
    : {
        href: ROUTES.freezer,
        title,
        detail: 'Kept there. Defrost it in the fridge the day before.',
      };
}

function toRow(line: LineForMeals, sayFor: SayFor): ShoppingRow {
  const { id, text, pack, optional, state, onList, toSend, spare, meals, quantity, amounts } = line;
  return {
    id,
    text,
    detail: joined([sayFor(line), pack && `Sold as: ${pack}`, optional && 'Optional']),
    inHouse: state === 'have',
    grown: isGrown(line) ? `On the list: ${onList ?? ''}. Still to add: ${toSend ?? ''}` : null,
    spare,
    spareChecks: line.spareChecks,
    fromSpare: cameFrom(
      'spare',
      meals.map(({ fromSpare }) => fromSpare),
    ),
    frozen: line.frozen ?? null,
    fromFreezer: toFreezer(meals),
    cupboard: line.cupboard ?? null,
    noAmount: quantity === undefined && amounts.length === 0,
    plans: meals.map(({ plan }) => plan),
  };
}

function groupOf({ state, onList, cupboard }: LineForMeals): ShoppingGroup['id'] {
  if (state === 'have') return 'in-house';
  if (cupboard) return 'to-check';
  return onList === null ? 'to-buy' : 'on-list';
}

/** The same thing in different units is two lines, which belong together. */
function byItem(lines: readonly LineForMeals[]): LineForMeals[] {
  const first = new Map<string, number>();
  lines.forEach(({ item }, index) => first.set(item, first.get(item) ?? index));
  return [...lines].sort((a, b) => (first.get(a.item) ?? 0) - (first.get(b.item) ?? 0));
}

/** What may be in the cupboard waits until somebody has looked. */
const isToSend = (line: LineForMeals): boolean =>
  line.toSend !== null && groupOf(line) !== 'to-check';

function whatToSend(lines: readonly LineForMeals[]): ToSend {
  const missing = lines.filter(isToSend);
  const waiting = lines.filter((line) => groupOf(line) === 'to-check').length;
  const topUps = missing.filter(isGrown).length;
  const fresh = missing.length - topUps;
  const what = [fresh > 0 && `${fresh} new`, topUps > 0 && count(topUps, 'top-up')]
    .filter(Boolean)
    .join(' and ');
  return {
    texts: missing.flatMap(({ toSend }) => toSend ?? []),
    lines: missing.flatMap(({ id, meals }) =>
      meals
        .filter(({ state }) => state === 'to-buy')
        .map(({ plan, needed }) => ({ plan, line: id, quantity: needed })),
    ),
    notYet:
      waiting > 0
        ? `${count(waiting, 'thing')} to look for in the cupboard first, not added yet.`
        : null,
    label: what ? `Add ${what} to Reminders` : 'Nothing new to add to Reminders',
  };
}

/** Only what was all on the list. Something that still needs a top-up is not all bought. */
function whatWasBought(lines: readonly LineForMeals[]): ShoppingView['bought'] {
  const waiting = lines.flatMap(({ id, meals }) =>
    meals.filter(({ state }) => state === 'sent').map(({ plan }) => ({ plan, line: id })),
  );
  const things = new Set(waiting.map(({ line }) => line)).size;
  if (things === 0) return null;
  const all = things === 1 ? 'the 1 thing on the list is' : `all ${things} on the list are`;
  return { lines: waiting, label: `Back from the shop: ${all} in the house` };
}

export function toShoppingView({ lines, spare }: MealsShopping, sayFor: SayFor): ShoppingView {
  const inOrder = byItem(lines);
  const rowsIn = (group: ShoppingGroup['id']) =>
    inOrder.filter((line) => groupOf(line) === group).map((line) => toRow(line, sayFor));
  const grown = lines.filter(isGrown).length;
  return {
    groups: [
      // Only where something was seen in the cupboard, so the list is as short as it can be.
      ...(rowsIn('to-check').length > 0
        ? [
            {
              id: 'to-check' as const,
              title: 'Check the cupboard',
              hint: 'Probably at home. Look before you shop',
              rows: rowsIn('to-check'),
            },
          ]
        : []),
      {
        id: 'to-buy',
        title: 'To buy',
        hint: 'Not on the Reminders list yet',
        rows: rowsIn('to-buy'),
      },
      {
        id: 'on-list',
        title: 'On the Reminders list',
        hint:
          grown > 0 ? `${grown} ${grown === 1 ? 'needs' : 'need'} more` : 'Waiting to be bought',
        rows: rowsIn('on-list'),
      },
      {
        id: 'in-house',
        title: 'In the house',
        hint: 'Untick if it is not',
        rows: rowsIn('in-house'),
      },
    ],
    toSend: whatToSend(lines),
    bought: whatWasBought(lines),
    spare,
    isEmpty: lines.length === 0,
  };
}

/** What still has to be done about the shopping, for a tab. Null when nothing has. */
export function shoppingLeft({ lines }: Pick<MealsShopping, 'lines'>): string | null {
  const toBuy = lines.filter(isToSend).length;
  if (toBuy > 0) return `${toBuy} to buy`;
  const toCheck = lines.filter((line) => groupOf(line) === 'to-check').length;
  return toCheck > 0 ? `${toCheck} to check` : null;
}
