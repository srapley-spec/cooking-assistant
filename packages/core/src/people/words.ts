/**
 * Matches the plain words that needs and recipes use. A miss could hurt somebody and a false alarm
 * costs a look, so a term also counts inside a longer word: "nuts" is named by "walnuts", and by
 * "doughnut" and "coconut" too.
 */

/** Below this, the start of a word means little: "pea" would be named by "pear". */
const LONG_ENOUGH_TO_START_A_WORD = 4;
/** Below this, so does the end of one, where a false alarm has a cost of its own. */
const LONG_ENOUGH_TO_END_A_WORD = 4;

/** Makes a plural and its singular the same. It does not have to give a real word. */
function stem(word: string): string {
  const single = word.replace(/(?<!s)s$/, '');
  // Short words are left alone, or "rye" would be found in "curry".
  return single.length > 4 ? single.replace(/e$/, '').replace(/y$/, 'i') : single;
}

/** "Gluten-free" says what is not there. "Milk, free range eggs" and "oil free from nuts" do not. */
const ABSENT = /(\p{L}+)(?:-|\s+)free\b(?!(?:-|\s+)(?:range|from|of)\b)/gu;

/** Text copied from a web page often has a longer dash, or one that does not break. */
export const plainDashes = (text: string): string => text.replace(/[\u2010-\u2015\u2212]/g, '-');

const lettersOf = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .match(/\p{L}+/gu) ?? [];

const wordsOf = (text: string) => lettersOf(text).map(stem);

type Matches = (word: string, wanted: string) => boolean;

const isWithin: Matches = (word, wanted) =>
  word.endsWith(wanted) ||
  (wanted.length >= LONG_ENOUGH_TO_START_A_WORD && word.startsWith(wanted));

/** The end of a word says what it is: shortbread is bread. "Floury" is not flour, nor a goat an oat. */
const isKindOf: Matches = (word, wanted) =>
  word === wanted ||
  // `stem` leaves "cake" alone and shortens "cheesecake", so the last e is not compared.
  (wanted.length >= LONG_ENOUGH_TO_END_A_WORD && word.endsWith(wanted.replace(/e$/, '')));

function isNamed(text: string, term: string, matches: Matches): boolean {
  const wanted = wordsOf(term);
  const words = wordsOf(plainDashes(text).toLowerCase().replace(ABSENT, 'without'));
  return words.some(
    (_, at) =>
      wanted.length > 0 && wanted.every((word, offset) => matches(words[at + offset] ?? '', word)),
  );
}

/** Whether the text names the term. "Gluten-free flour" does not name gluten. */
export const names = (text: string, term: string): boolean => isNamed(text, term, isWithin);

/** The same for a term from a list somebody wrote with care, which has every form it needs. */
export const namesExactly = (text: string, term: string): boolean => isNamed(text, term, isKindOf);

/** The last word says what kind of thing it is: "tree nuts" are nuts. */
const kindOf = (text: string) => lettersOf(text).at(-1) ?? text;

/** More than one thing in one entry, such as "nuts, celery" or "nuts and celery". */
export const isList = (text: string): boolean => /[,;/&+()\n]|\b(?:and|or)\b/i.test(text);

/**
 * Whether something a recipe declares could be what the term means. Either can be the more general:
 * "tree nuts" may be the walnuts someone avoids, and "walnuts" are the "tree nuts" they do.
 */
export function mayBe(declared: string, term: string): boolean {
  return names(declared, kindOf(term)) || names(term, kindOf(declared));
}

/** Whether the text says every word of the term together, and not as part of longer words. */
export function says(text: string, term: string): boolean {
  const wanted = wordsOf(term);
  const words = wordsOf(text);
  return (
    wanted.length > 0 &&
    words.some((_, at) => wanted.every((word, offset) => words[at + offset] === word))
  );
}

/** Whether the text says the term and nothing besides, other than the words given as harmless. */
export function saysOnly(text: string, term: string, harmless: readonly string[]): boolean {
  if (!says(text, term)) return false;
  const known = new Set([term, ...harmless].flatMap(wordsOf));
  return wordsOf(text).every((word) => known.has(word));
}

export const isSame = (one: string, other: string): boolean =>
  wordsOf(one).join(' ') === wordsOf(other).join(' ');
