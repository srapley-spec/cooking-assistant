/** Invented recipes for the tests of allergens. */
import type { Recipe } from '../types.ts';
import { allergenFor } from './allergens.ts';

const found = allergenFor('gluten');
if (!found) throw new Error('Gluten is not on the list');
export const gluten = found;

export const made = (items: string[], over: Partial<Recipe> = {}): Recipe => ({
  v: 1,
  id: 'invented',
  name: 'Invented',
  source: { title: 'Invented' },
  serves: 2,
  ingredients: items.map((item, index) => ({ id: `item-${index}`, item })),
  steps: [],
  ...over,
});
export const FREE = { checkedFree: ['gluten'] };
export const CLAIMED = { diet: ['gluten-free'] };
