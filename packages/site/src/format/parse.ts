/** A number typed by a person, with either decimal mark, or null if it is not one. */
export function parseNumber(typed: string): number | null {
  const text = typed.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
}
