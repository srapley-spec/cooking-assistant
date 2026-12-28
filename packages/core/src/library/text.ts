/** Lower case, without accents, so that what is typed on a phone finds what was written. */
export const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Whether every word typed appears somewhere in the texts. */
export function mentions(texts: readonly string[], typed: string): boolean {
  const all = plain(texts.join('\n'));
  return plain(typed)
    .split(/\s+/)
    .every((word) => all.includes(word));
}
