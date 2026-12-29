/** How much of something there is: written, typed, and what is left after some is used. */
import type { FrozenAmount } from '@cooking-assistant/core';
import { FRACTIONS, formatQuantity } from '../format/quantity.ts';

const WEIGHED = new Set(['g', 'kg', 'ml', 'l']);
const QUARTER = 0.25;

export const amountText = (amount: FrozenAmount | null): string =>
  amount ? formatQuantity(amount) : 'Amount not given';

const SIGNS = FRACTIONS.map(([, sign]) => sign).join('');
const TYPED = new RegExp(`^(\\d+(?:[.,]\\d+)?)?\\s*([${SIGNS}])?\\s*(.*)$`, 'u');

/**
 * "500 g", "2 tubs" and "1½ loaves" as typed. "Big bag" is one of them, and nothing at all is null.
 * Undefined when it says there is none.
 */
export function parseAmount(typed: string): FrozenAmount | null | undefined {
  const text = typed.trim();
  if (text === '') return null;
  const [, whole, sign, unit] = TYPED.exec(text) ?? [];
  const fraction = FRACTIONS.find(([, mark]) => mark === sign)?.[0] ?? 0;
  const said = whole !== undefined || sign !== undefined;
  const quantity = said ? Number((whole ?? '0').replace(',', '.')) + fraction : 1;
  if (quantity <= 0) return undefined;
  return unit ? { quantity, unit } : { quantity };
}

/** Counted one at a time, or else judged by eye. */
export const isCounted = (amount: FrozenAmount | null): amount is FrozenAmount =>
  amount !== null &&
  !WEIGHED.has(amount.unit ?? '') &&
  Number.isInteger(amount.quantity) &&
  amount.quantity > 1;

/** What is there after using some, judged by eye: `part` is about three quarters, half or a quarter. */
export function partLeft(amount: FrozenAmount | null, part: number): FrozenAmount {
  if (!amount) return { quantity: part, unit: 'left' };
  const left = amount.quantity * part;
  const quantity = WEIGHED.has(amount.unit ?? '')
    ? Number(left.toPrecision(2))
    : Math.max(QUARTER, Math.floor(left / QUARTER) * QUARTER);
  return { ...amount, quantity };
}
