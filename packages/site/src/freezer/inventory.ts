/** A drawer being listed: what was read or typed, before any of it is saved. */
import {
  omit,
  roughlyFrozen,
  type ReadFrozenThing,
  type RoughlyFrozen,
} from '@cooking-assistant/core';
import type { NewFrozenThing } from '../api/freezer.ts';
import type { Option } from '../components/choices.tsx';
import type { Flag } from '../components/status-flag.tsx';
import { count } from '../format/words.ts';
import { amountText } from './amounts.ts';
import { applyWords, NEW_THING, type ThingWords } from './edit-thing.ts';
import { whenText } from './frozen-text.ts';

/** The id is made here and sent with it, so that a drawer sent twice is saved once. */
export interface CheckLine {
  id: string;
  read: ReadFrozenThing;
}

export type WhenFrozen = RoughlyFrozen | 'not-known';

export const WHEN_OPTIONS: Option<WhenFrozen>[] = [
  { id: 'this-month', label: 'This month' },
  { id: 'few-months', label: 'A few months ago' },
  { id: 'over-six-months', label: 'Over six months ago' },
  { id: 'not-known', label: 'Do not know' },
];

export const toLines = (things: readonly ReadFrozenThing[]): CheckLine[] =>
  things.map((read) => ({ id: crypto.randomUUID(), read }));

export const typedLine = (typed: ThingWords): CheckLine => ({
  id: crypto.randomUUID(),
  read: { ...applyWords(NEW_THING, typed), check: null },
});

export const isUnsure = ({ read }: CheckLine): boolean => read.unsure || read.check !== null;

export const settled = (line: CheckLine): CheckLine => ({
  ...line,
  read: { ...line.read, unsure: false, check: null },
});

export const corrected = (line: CheckLine, typed: ThingWords): CheckLine =>
  settled({ ...line, read: applyWords(line.read, typed) });

const hasDate = ({ frozen, bestBefore }: ReadFrozenThing): boolean =>
  frozen !== null || bestBefore !== null;

export interface CheckRow {
  id: string;
  name: string;
  amount: string;
  detail: string;
  flags: Flag[];
  isUnsure: boolean;
}

export function toCheckRow(line: CheckLine, when: WhenFrozen | null, today: string): CheckRow {
  const { read, id } = line;
  const answer = WHEN_OPTIONS.find((option) => option.id === when)?.label.toLowerCase();
  const fromAnswer = answer ? `Frozen: ${answer}` : 'Uses the answer below';
  const unsure = isUnsure(line);
  return {
    id,
    name: read.name,
    amount: amountText(read.amount),
    detail: hasDate(read) ? whenText(read, today) : fromAnswer,
    flags: unsure ? [{ tone: 'unconfirmed', text: read.check ?? 'Not sure what it is' }] : [],
    isUnsure: unsure,
  };
}

/** What was given for one thing is kept; the one answer for the lot fills in the rest. */
export function toSave(
  lines: readonly CheckLine[],
  { place, when, today }: { place: string; when: WhenFrozen | null; today: string },
): NewFrozenThing[] {
  const rough = when === null || when === 'not-known' ? null : roughlyFrozen(when, today);
  return lines.map((line) => {
    const thing = omit(line.read, ['check']);
    const frozen = hasDate(line.read) ? thing.frozen : rough;
    return { ...thing, id: line.id, place, frozen, unsure: isUnsure(line) };
  });
}

export const things = (n: number): string => count(n, 'thing');
