/** Matches the plain words that needs and recipes use: "Nuts" is in "tree nuts" and "a nut". */

/** Good enough to match a plural with its singular. It does not have to give a real word. */
const stem = (word: string) =>
  word
    .replace(/ies$/, 'y')
    .replace(/oes$/, 'o')
    .replace(/(?<!s)s$/, '');

const wordsOf = (text: string) => (text.toLowerCase().match(/\p{L}+/gu) ?? []).map(stem);

/** Whether the text names the term. "Gluten-free flour" does not name gluten. */
export function names(text: string, term: string): boolean {
  const wanted = wordsOf(term);
  const words = wordsOf(text);
  return words.some(
    (_, at) =>
      wanted.length > 0 &&
      wanted.every((word, offset) => words[at + offset] === word) &&
      words[at + wanted.length] !== 'free',
  );
}

export const isSame = (one: string, other: string): boolean =>
  wordsOf(one).join(' ') === wordsOf(other).join(' ');
