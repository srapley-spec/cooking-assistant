/** Above this, a shop or a kitchen has no use for a fraction. */
const WHOLE_FROM = 10;
const DECIMAL_PLACES = 2;

/** A quantity as a person would write it: 1200, 6.75, 0.5. */
export function writeQuantity(quantity: number): string {
  if (quantity >= WHOLE_FROM) return String(Math.round(quantity));
  return String(Number(quantity.toFixed(DECIMAL_PLACES)));
}

/** `600 g carrots`, `6.75 leeks`, or `salt, to taste`. */
export function writeAmount(line: {
  item: string;
  quantity?: number | undefined;
  unit?: string | undefined;
  amounts?: readonly string[] | undefined;
}): string {
  const { item, quantity, unit, amounts = [] } = line;
  if (quantity === undefined) return [item, ...amounts].join(', ');
  return [writeQuantity(quantity), unit, item].filter(Boolean).join(' ');
}
