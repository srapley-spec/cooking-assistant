/** Says what a change is in words, from the recipe itself, so an assistant cannot misdescribe it. */
import { ALLERGENS, sayWay, valueAt, type Recipe } from '@cooking-assistant/core';
import type { Shown, ValueChange } from './types.ts';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function plainly(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function minutes(value: unknown): string {
  if (isObject(value)) return `${plainly(value['min'])} to ${plainly(value['max'])} minutes`;
  return value === 1 ? '1 minute' : `${plainly(value)} minutes`;
}

const degrees = (value: unknown) => `${plainly(value)}°C`;

/** The footnote as it will read, with each ingredient by its name. */
function waysFree(value: unknown, around: unknown): string {
  const ways = (value ?? []) as NonNullable<Recipe['canBeMadeFree']>;
  const { ingredients = [] } = around as Partial<Recipe>;
  const itemOf = (id: string) => ingredients.find((one) => one.id === id)?.item ?? id;
  return ways
    .flatMap(({ allergen, swaps, notes = [] }) => [
      `To make it ${ALLERGENS.find(({ id }) => id === allergen)?.free ?? allergen}:`,
      ...sayWay({
        swaps: swaps.map(({ ingredient, use }) => ({ item: itemOf(ingredient), use })),
        notes,
      }),
    ])
    .join('\n');
}

/** How a field reads, where its bare value would not say enough. */
const FIELDS: Readonly<Record<string, (value: unknown, around: unknown) => string>> = {
  canBeMadeFree: waysFree,
  minutes,
  activeMinutes: minutes,
  maxMinutes: minutes,
  offsetMinutes: minutes,
  target: degrees,
  safeMinimum: degrees,
  temperature: degrees,
  quantity: (value, around) =>
    [plainly(value), isObject(around) ? around['unit'] : undefined].filter(Boolean).join(' '),
};

/** Field names as a person would say them. */
const LABELS: Readonly<Record<string, string>> = {
  after: 'starts after',
  canBeMadeFree: 'how it can be made free of an allergen',
  allProbes: 'waits for every probe',
  when: 'only when',
  activeMinutes: 'hands-on time',
  minutes: 'time',
  maxMinutes: 'longest wait',
  target: 'target temperature',
  safeMinimum: 'safe minimum',
  endText: 'what to do when it ends',
  serves: 'how many it serves',
};

/** What leaving a field out means, where that is more than it not being set. */
const LEFT_OUT: Readonly<Record<string, string>> = { after: 'the step before it, if there is one' };

const labelOf = (key: string): string =>
  LABELS[key] ?? key.replaceAll(/([A-Z])/g, ' $1').toLowerCase();

/** The words a step or an ingredient is known by, and the fields they already cover. */
function headlineOf(value: Json): { words: string; covers: string[] } | undefined {
  if (typeof value['text'] === 'string') {
    const key = value['minutes'] === undefined ? 'activeMinutes' : 'minutes';
    const time = value[key];
    const words = time === undefined ? value['text'] : `${value['text']} (${minutes(time)})`;
    return { words, covers: ['text', key] };
  }
  const { quantity, unit, amount, item } = value;
  if (item === undefined) return undefined;
  const words = [quantity ?? amount, unit, item].filter(Boolean).map(plainly).join(' ');
  return { words, covers: ['quantity', 'unit', 'amount', 'item'] };
}

const fieldOf = (value: Json, key: string): string =>
  `${labelOf(key)}: ${describeValue(key, value[key], value, '; ') || 'not set'}`;

/** Everything an item says. A field left out here would be confirmed by somebody who never saw it. */
function wholeItem(value: Json): string {
  const headline = headlineOf(value);
  const rest = Object.keys(value).filter((key) => !headline?.covers.includes(key));
  const fields = rest.map((key) => fieldOf(value, key));
  return [...(headline ? [headline.words] : []), ...fields].join(', ') || 'nothing';
}

export function describeValue(
  key: string,
  value: unknown,
  around?: unknown,
  separator = '\n',
): string {
  if (value === undefined || value === null) return isObject(around) ? (LEFT_OUT[key] ?? '') : '';
  const field = FIELDS[key];
  if (field) return field(value, around);
  if (Array.isArray(value)) {
    return value.map((item) => describeValue('', item)).join(separator) || 'nothing';
  }
  return isObject(value) ? wholeItem(value) : plainly(value);
}

/** One side of an item put in, taken out or replaced whole: what it is known by, then what differs. */
function sideOf(value: Json, other: Json): string {
  const [mine, theirs] = [headlineOf(value), headlineOf(other)];
  if (!mine) return wholeItem(value);
  const differing = [...new Set([...Object.keys(value), ...Object.keys(other)])]
    .filter((key) => !(mine.covers.includes(key) && (theirs ?? mine).covers.includes(key)))
    .filter((key) => JSON.stringify(value[key]) !== JSON.stringify(other[key]))
    .toSorted();
  return [mine.words, ...differing.map((key) => fieldOf(value, key))].join('\n');
}

const nameOf = (item: unknown): string | undefined => {
  if (!isObject(item)) return undefined;
  const name = item['text'] ?? item['item'] ?? item['label'] ?? item['recipe'] ?? item['place'];
  return typeof name === 'string' ? name.replace(/\.$/, '') : undefined;
};

/** The recipe, then each named thing on the way to the value, then the field. */
function titleOf(recipe: Recipe, keys: string[], after: Recipe): string {
  const inside = keys.flatMap((_, index) => {
    const path = keys.slice(0, index + 1).join('/');
    return nameOf(valueAt(recipe, path) ?? valueAt(after, path)) ?? [];
  });
  const last = keys.at(-1) ?? '';
  const isWholeItem = keys.length === 2 && inside.length > 0;
  return [recipe.name, ...inside, ...(isWholeItem ? [] : [labelOf(last)])].join(': ');
}

/** A change to a recipe, given the recipe as it is and as it would be. */
export function describeChange({ path }: ValueChange, before: Recipe, after: Recipe): Shown {
  const keys = path.split('/');
  const last = keys.at(-1) ?? '';
  const around = keys.slice(0, -1).join('/');
  const show = (recipe: Recipe, other: Recipe) => {
    const value = valueAt(recipe, path);
    const beside = valueAt(other, path) ?? { id: last };
    if (!FIELDS[last] && isObject(value) && isObject(beside)) return sideOf(value, beside);
    return describeValue(last, value, around ? valueAt(recipe, around) : recipe);
  };
  const step = keys[0] === 'steps' && before.steps.find(({ id }) => id === keys[1]);
  return {
    title: titleOf(before, keys, after),
    target: step
      ? { level: 'step', id: `${before.id}/${step.id}` }
      : { level: 'recipe', id: before.id },
    before: show(before, after),
    after: show(after, before),
  };
}
