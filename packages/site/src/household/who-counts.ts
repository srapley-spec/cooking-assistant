/** Says who a recipe or a meal is taken to be for, so that nobody is left out without a word. */
import {
  notCounted,
  usuallyEats,
  usualTable,
  type Coming,
  type Household,
} from '@cooking-assistant/core';
import { inWords } from '../format/words.ts';

/** Whoever is picked, or whoever usually eats here when nobody is. */
export const tableOf = (household: Household, picked: Coming | null): Coming =>
  picked && picked.ids.length > 0 ? picked : usualTable(household);

function leftOut(household: Household, picked: Coming | null): string | null {
  const left = notCounted(household, tableOf(household, picked));
  if (left.length === 0) return null;
  const names = left.map(({ name, needs }) => `${name} (${needs.join(', ')})`);
  return `Not counted: ${inWords(names)}. Pick them if they’re eating.`;
}

function nobodyPicked({ people }: Household): string {
  const names = people.filter(usuallyEats).map(({ name }) => name);
  return names.length === 0
    ? 'With nobody picked, nobody’s needs count.'
    : `With nobody picked, it is checked for ${inWords(names)}.`;
}

/** Whose needs count and whose do not. Empty when everybody listed with a need is picked. */
export function whoCountsText(household: Household, picked: Coming | null): string {
  const isPicked = picked !== null && picked.ids.length > 0;
  return [isPicked ? null : nobodyPicked(household), leftOut(household, picked)]
    .filter(Boolean)
    .join(' ');
}
