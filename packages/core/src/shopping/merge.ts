import { writeAmount } from './quantity.ts';

/** One wish for something to buy: a recipe's ingredient, or one meal's line of a list. */
export interface Wanted {
  item: string;
  quantity?: number | undefined;
  unit?: string | undefined;
  amounts: readonly string[];
  pack?: string | undefined;
  optional: boolean;
}

/** The same thing in the same unit, added up and written out. */
export interface Merged {
  /** What to buy, ready to show or to send to a list. */
  text: string;
  item: string;
  /** Missing when no recipe gives a number. */
  quantity?: number;
  unit?: string;
  /** What the recipes say when it is not a number: to taste, enough to cover. */
  amounts: string[];
  /** The pack a recipe says it is sold in. */
  pack?: string;
  /** Every recipe that wants it can do without it. */
  optional: boolean;
}

export const different = <T>(values: readonly (T | undefined)[]): T[] => [
  ...new Set(values.filter((value) => value !== undefined)),
];

/** Every one given has to be for the same item in the same unit. */
export function merge(wanted: readonly [Wanted, ...Wanted[]]): Merged {
  const [{ item, unit }] = wanted;
  const hasNumber = wanted.some(({ quantity }) => quantity !== undefined);
  const quantity = wanted.reduce((sum, line) => sum + (line.quantity ?? 0), 0);
  const [pack] = different(wanted.map((line) => line.pack));
  const amounts = different(wanted.flatMap((line) => line.amounts));
  const measured = hasNumber ? { quantity, ...(unit === undefined ? {} : { unit }) } : {};
  return {
    text: writeAmount({ item, amounts, ...measured }),
    item,
    ...measured,
    amounts,
    ...(pack === undefined ? {} : { pack }),
    optional: wanted.every(({ optional }) => optional),
  };
}
