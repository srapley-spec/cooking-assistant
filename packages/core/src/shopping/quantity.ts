/** Above this, a shop or a kitchen has no use for a fraction. */
const WHOLE_FROM = 10;
const DECIMAL_PLACES = 2;

/** A quantity as a person would write it: 1200, 6.75, 0.5. */
export function writeQuantity(quantity: number, unit?: string): string {
  const rounded = Number(quantity.toFixed(DECIMAL_PLACES));
  if (rounded < WHOLE_FROM) return String(rounded);
  // Something counted is rounded up, so that there is enough: 11.25 eggs is 12.
  return String(unit === undefined ? Math.ceil(rounded) : Math.round(rounded));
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
  return [writeQuantity(quantity, unit), unit, item].filter(Boolean).join(' ');
}
