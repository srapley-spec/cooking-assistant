/** Finding words in the sentences of a recipe. */
import type { Step } from '../types.ts';

const escaped = (word: string) => word.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/** Whether the text has any of these words or phrases, as whole words, in any case. */
export const hasAny = (text: string, words: readonly string[]): boolean =>
  words.some((word) => new RegExp(String.raw`\b${escaped(word)}\b`, 'i').test(text));

/** Everything a step says: what to do, how, and what its timer says at the end. */
export const saidBy = ({ text, detail = [], endText = '' }: Step): string =>
  [text, ...detail, endText].join(' ');

/** Whether the text gives an amount as a number with one of these units, such as 100g. */
export const hasAmount = (text: string, units: readonly string[]): boolean =>
  new RegExp(String.raw`\d\s?(${units.map(escaped).join('|')})\b`, 'i').test(text);
