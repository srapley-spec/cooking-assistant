/** Reads how much, or for how many, out of a sentence. A guess to start from, never an answer. */
import { foodWords } from '@cooking-assistant/core';
import words from '../config/how-much-words.json';
import { parseNumber } from '../format/parse.ts';

export interface AmountSaid {
  people?: number;
  have?: { item: string; quantity: number; unit?: string | undefined };
}

const SENTENCE_ENDS = /[.;!?](?=\s|$)/u;
const PIECES = /\d+(?:[.,]\d+)?|\p{L}+|[,:]/gu;

const NUMBERS: Readonly<Record<string, number>> = words.numbers;
const UNITS: Readonly<Record<string, string>> = words.units;
const COUNTED = new Set(foodWords(words.counted.join(' ')));

const numberIn = (piece: string): number | undefined =>
  /^\d/.test(piece) ? (parseNumber(piece) ?? undefined) : NUMBERS[piece];

/** The words for the food, up to the end of what is being counted. */
function foodIn(pieces: readonly string[]): string[] {
  const start = words.fillers.includes(pieces[0] ?? '') ? 1 : 0;
  const rest = pieces.slice(start);
  const end = rest.findIndex((piece) => !/^\p{L}/u.test(piece) || words.ends.includes(piece));
  return rest.slice(0, Math.min(end === -1 ? rest.length : end, words.mostWords));
}

/** Nothing measured is a person. Something counted is food only if it clearly is. */
const isFood = (food: readonly string[], unit: string | undefined): boolean =>
  unit !== undefined
    ? !words.notFood.includes(food[0] ?? '')
    : foodWords(food.join(' ')).some((word) => COUNTED.has(word)) ||
      words.describing.includes(food[0] ?? '');

/** What is counted after the number, if it is food. */
function haveAt(after: readonly string[], quantity: number): AmountSaid['have'] {
  const unit = UNITS[after[0] ?? ''];
  const food = foodIn(unit === undefined ? after : after.slice(1));
  return food.length > 0 && isFood(food, unit)
    ? { item: food.join(' '), quantity, unit }
    : undefined;
}

/** "6 people", or "for 6" with no time or unit after it. */
function isPeopleAt(pieces: readonly string[], at: number): boolean {
  const next = pieces[at + 1] ?? '';
  if (words.people.includes(next)) return true;
  const isOther = words.notFood.includes(next) || UNITS[next] !== undefined;
  return !isOther && words.beforePeople.includes(pieces[at - 1] ?? '');
}

/** "2 adults and 1 toddler" are 3. Any other number of people takes the place of the last one. */
const isMorePeople = (pieces: readonly string[], at: number): boolean =>
  words.and.includes(pieces[at - 1] ?? '') && words.people.includes(pieces[at - 2] ?? '');

function amountIn(sentence: string): AmountSaid {
  const pieces = sentence.toLowerCase().match(PIECES) ?? [];
  return pieces.reduce<AmountSaid>((found, piece, at) => {
    const quantity = numberIn(piece);
    if (!quantity) return found;
    const have = haveAt(pieces.slice(at + 1), quantity);
    // The first food named in a sentence is likelier to be what it is built on.
    if (have) return { have, ...found };
    if (!isPeopleAt(pieces, at)) return found;
    const before = isMorePeople(pieces, at) ? (found.people ?? 0) : 0;
    return { ...found, people: before + quantity };
  }, {});
}

/** In what was said, oldest first: the last of each that was named. */
export const amountSaid = (said: readonly string[]): AmountSaid =>
  said
    .flatMap((text) => text.split(SENTENCE_ENDS))
    .reduce<AmountSaid>((found, sentence) => ({ ...found, ...amountIn(sentence) }), {});
