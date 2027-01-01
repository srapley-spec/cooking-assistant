/** Reads how much, or for how many, out of a sentence. A guess to start from, never an answer. */
import words from '../config/how-much-words.json';

export interface AmountSaid {
  people?: number;
  have?: { item: string; quantity: number; unit?: string | undefined };
}

const PIECES = /\d+(?:[.,]\d+)?|\p{L}+|[,.;:!?]/gu;

const NUMBERS: Readonly<Record<string, number>> = words.numbers;
const UNITS: Readonly<Record<string, string>> = words.units;

const numberIn = (piece: string): number | undefined =>
  /^\d/.test(piece) ? Number(piece.replace(',', '.')) : NUMBERS[piece];

/** The words for the food, up to the end of what is being counted. */
function foodIn(pieces: readonly string[]): string[] {
  const start = words.fillers.includes(pieces[0] ?? '') ? 1 : 0;
  const rest = pieces.slice(start);
  const end = rest.findIndex((piece) => !/^\p{L}/u.test(piece) || words.ends.includes(piece));
  return rest.slice(0, Math.min(end === -1 ? rest.length : end, words.mostWords));
}

/** What is counted after the number, if it is food. */
function haveAt(after: readonly string[], quantity: number): AmountSaid['have'] {
  const unit = UNITS[after[0] ?? ''];
  const [first, ...rest] = foodIn(unit === undefined ? after : after.slice(1));
  if (first === undefined || words.notFood.includes(first)) return undefined;
  return { item: [first, ...rest].join(' '), quantity, unit };
}

/** "6 people", or "for 6" with nothing after it. */
function isPeopleAt(pieces: readonly string[], at: number): boolean {
  const after = pieces.slice(at + 1);
  if (words.people.includes(after[0] ?? '')) return true;
  return foodIn(after).length === 0 && words.beforePeople.includes(pieces[at - 1] ?? '');
}

function readAt(pieces: readonly string[], at: number, quantity: number): AmountSaid {
  if (isPeopleAt(pieces, at)) return { people: quantity };
  const have = haveAt(pieces.slice(at + 1), quantity);
  return have ? { have } : {};
}

/** In what was said, oldest first: the last of each that was named. */
export function amountSaid(said: readonly string[]): AmountSaid {
  return said.reduce<AmountSaid>((found, text) => {
    const pieces = text.toLowerCase().match(PIECES) ?? [];
    return pieces.reduce<AmountSaid>((before, piece, at) => {
      const quantity = numberIn(piece);
      return quantity ? { ...before, ...readAt(pieces, at, quantity) } : before;
    }, found);
  }, {});
}
