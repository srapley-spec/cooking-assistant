/** A comma and three digits is a thousand to some and a fraction to others, so it is refused. */
const PERHAPS_THOUSANDS = /,\d{3}$/;

/** A number typed by a person, with either decimal mark, or null if it is not clearly one. */
export function parseNumber(typed: string): number | null {
  const text = typed.trim();
  if (PERHAPS_THOUSANDS.test(text) || !/^-?\d+([.,]\d+)?$/.test(text)) return null;
  return Number(text.replace(',', '.'));
}
