/** How much of something there is: written, typed, and what is left after some is used. */
import type { FrozenAmount } from '@cooking-assistant/core';
import { parseNumber } from '../format/parse.ts';
import { FRACTIONS, formatQuantity } from '../format/quantity.ts';

const WEIGHED = new Set(['g', 'kg', 'ml', 'l']);
const QUARTER = 0.25;

export const amountText = (amount: FrozenAmount | null): string =>
  amount ? formatQuantity(amount) : 'Amount not given';

const SIGNS = FRACTIONS.map(([, sign]) => sign).join('');
const NUMBER = String.raw`\d+(?:[.,]\d+)?`;
/** "2", "½", "1½", "1/2" or "1 1/2", and then anything that is not more of a number. */
const TYPED = new RegExp(
  String.raw`^(?:(?<top>\d+)/(?<bottom>\d+)|(?<whole>${NUMBER})(?:\s*(?<sign>[${SIGNS}])|\s+(?<over>\d+)/(?<under>\d+))?|(?<only>[${SIGNS}]))\s*(?<unit>(?!and\s)\p{L}.*)?$`,
  'u',
);
const WORDS = 'a one two three four five six seven eight nine ten eleven twelve'.split(' ');
const COUNT = new RegExp(`^(?:an|${WORDS.join('|')})(?=\\s|$)`, 'i');
const HALF = /^(?:(?:an?|one)\s+)?half(?:\s+an?)?(?=\s|$)/i;
const AND_A_HALF = /^(\d+)\s+and\s+a\s+half(?=\s|$)/i;

const signed = (sign: string | undefined): number =>
  FRACTIONS.find(([, mark]) => mark === sign)?.[0] ?? 0;
const divided = (top = '0', bottom = '1'): number => Number(top) / Number(bottom);

/** "Two tubs", "half a loaf" and "two and a half loaves", with the number written as one. */
function withNumber(text: string): string {
  const said = text
    .replace(HALF, '½')
    .replace(COUNT, (word) => String(Math.max(1, WORDS.indexOf(word.toLowerCase()))))
    .replace(AND_A_HALF, '$1½');
  return /^\p{L}/u.test(said) ? `1 ${said}` : said;
}

/**
 * "500 g", "2 tubs", "1/2 loaf" and "half a loaf" as typed. "Big bag" is one of them, and nothing at
 * all is null. Undefined when it cannot be read as one amount, such as "3-4" or "1,000 g", where the
 * comma means a thousand to some people and a fraction to others.
 */
export function parseAmount(typed: string): FrozenAmount | null | undefined {
  const text = typed.trim();
  if (text === '') return null;
  const found = TYPED.exec(withNumber(text))?.groups;
  if (!found) return undefined;
  const { top, bottom, whole = '0', sign, over, under, only, unit } = found;
  const plain = parseNumber(whole);
  if (plain === null) return undefined;
  const quantity = plain + signed(sign ?? only) + divided(top, bottom) + divided(over, under);
  if (!(quantity > 0 && Number.isFinite(quantity))) return undefined;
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
