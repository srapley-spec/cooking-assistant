/** Something in the freezer as typed in boxes, and back again. */
import { FREEZER_KINDS, type FrozenThing } from '@cooking-assistant/core';
import type { Option } from '../components/choices.tsx';
import { amountText, parseAmount } from './amounts.ts';

export interface ThingWords {
  name: string;
  amount: string;
  /** Empty when not known. */
  kind: string;
  /** Empty when only roughly known, or not at all. */
  frozen: string;
  bestBefore: string;
}

type Thing = Omit<FrozenThing, 'place'>;

export const NOTHING_TYPED: ThingWords = {
  name: '',
  amount: '',
  kind: '',
  frozen: '',
  bestBefore: '',
};

export const KIND_OPTIONS: Option[] = [
  { id: '', label: 'Not known' },
  ...Object.entries(FREEZER_KINDS).map(([id, { label }]) => ({ id, label })),
];

export const wordsFor = ({ name, amount, kind, frozen, bestBefore }: Thing): ThingWords => ({
  name,
  amount: amount ? amountText(amount) : '',
  kind: kind ?? '',
  frozen: frozen && frozen.from === frozen.to ? frozen.to : '',
  bestBefore: bestBefore ?? '',
});

export const NEW_THING: Thing = {
  name: '',
  amount: null,
  kind: null,
  frozen: null,
  bestBefore: null,
  unsure: false,
};

/** Why what is typed cannot be saved, or null when it can. */
export function wordsProblem({ name, amount, frozen }: ThingWords, today: string): string | null {
  if (name.trim() === '') return 'Say what it is.';
  if (parseAmount(amount) === undefined)
    return 'Say how much there is as one amount, such as 500 g, 1000 g or 2 tubs, or leave it empty.';
  if (frozen > today) return 'It cannot have been frozen on a day still to come.';
  return null;
}

/** A rough date stays as it was until a day is given. */
function frozenOn(was: Thing, day: string): Thing['frozen'] {
  if (day === wordsFor(was).frozen) return was.frozen;
  return day === '' ? null : { from: day, to: day };
}

/** The same words give the same amount back, even one that does not write out exactly. */
const amountIn = (was: Thing, typed: string): Thing['amount'] =>
  typed === wordsFor(was).amount ? was.amount : (parseAmount(typed) ?? null);

/** Only what was changed is changed. Naming it, or saying what kind of food it is, settles it. */
export function applyWords<T extends Thing>(was: T, typed: ThingWords): T {
  const before = wordsFor(was);
  const name = typed.name.trim();
  const isNamed = name !== before.name || (typed.kind !== '' && typed.kind !== before.kind);
  return {
    ...was,
    name,
    amount: amountIn(was, typed.amount),
    kind: typed.kind || null,
    frozen: frozenOn(was, typed.frozen),
    bestBefore: typed.bestBefore || null,
    unsure: was.unsure && !isNamed,
  };
}
