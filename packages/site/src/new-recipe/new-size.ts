/** How much a new recipe should make, while it is being picked. */
import type { HowMuchWanted } from '@cooking-assistant/core';
import meal from '../config/meal.json';
import { parseNumber } from '../format/parse.ts';
import { amountSaid } from './amount-said.ts';

export interface NewSize {
  by: HowMuchWanted['by'];
  people: number;
  /** As typed: what there is, how much of it, and its unit, or none for a count. */
  item: string;
  quantity: string;
  unit: string;
}

/** The likely answer: an amount that was named, then the people named, then who is eating. */
export function firstSize(said: readonly string[], eating: number): NewSize {
  const { have, people } = amountSaid(said);
  return {
    by: have ? 'ingredient' : 'people',
    people: Math.min(people ?? (eating || meal.people), meal.mostPeople),
    item: have?.item ?? '',
    quantity: have ? String(have.quantity) : '',
    unit: have?.unit ?? '',
  };
}

/** Null while there is nothing to go by. */
export function wantedFrom({ by, people, item, quantity, unit }: NewSize): HowMuchWanted | null {
  if (by === 'people') return { by, people };
  const amount = parseNumber(quantity);
  const named = item.trim();
  if (!amount || amount < 0 || named === '') return null;
  return { by, item: named, quantity: amount, ...(unit && { unit }) };
}
