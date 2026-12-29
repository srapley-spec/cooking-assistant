import type { Ingredient } from '@cooking-assistant/core';

/** Units written against the number: 175g. Spoons and anything else take a space: 1 tsp. */
const CLOSE_UNITS = new Set(['g', 'kg', 'ml', 'l']);

/** Spoons and counts are measured in fractions, not decimals. */
export const FRACTIONS: readonly [number, string][] = [
  [0.25, '¼'],
  [1 / 3, '⅓'],
  [0.5, '½'],
  [2 / 3, '⅔'],
  [0.75, '¾'],
];
const CLOSE_ENOUGH = 0.01;

const asDecimal = (n: number): string => String(Number(n.toFixed(2)));

function asFraction(n: number): string {
  const whole = Math.floor(n);
  const fraction = FRACTIONS.find(([value]) => Math.abs(n - whole - value) < CLOSE_ENOUGH);
  if (!fraction) return asDecimal(n);
  return whole === 0 ? fraction[1] : `${whole}${fraction[1]}`;
}

interface Amount {
  quantity?: number | undefined;
  unit?: string | undefined;
  amount?: string | undefined;
}

/** The whole ingredient on one line: "175g strawberry jam", or "salt, to taste". */
export function formatIngredient(ingredient: Amount & Pick<Ingredient, 'item'>): string {
  const quantity = formatQuantity(ingredient);
  if (quantity === '') return ingredient.item;
  return ingredient.quantity === undefined
    ? `${ingredient.item}, ${quantity}`
    : `${quantity} ${ingredient.item}`;
}

/** The amount as a cook reads it, or an empty string when the recipe gives none. */
export function formatQuantity({ quantity, unit, amount }: Amount): string {
  if (quantity === undefined) return amount ?? '';
  if (unit !== undefined && CLOSE_UNITS.has(unit)) return `${asDecimal(quantity)}${unit}`;
  return [asFraction(quantity), unit].filter(Boolean).join(' ');
}
