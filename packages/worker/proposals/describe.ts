/** Says what a change is in words, from the recipe itself, so an assistant cannot misdescribe it. */
import { valueAt, type Recipe } from '@cooking-assistant/core';
import type { Shown, ValueChange } from './types.ts';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const plainly = (value: unknown): string =>
  typeof value === 'string' ? value : JSON.stringify(value);

function minutes(value: unknown): string {
  if (isObject(value)) return `${plainly(value['min'])} to ${plainly(value['max'])} minutes`;
  return value === 1 ? '1 minute' : `${plainly(value)} minutes`;
}

const degrees = (value: unknown) => `${plainly(value)}°C`;

/** How a field reads, where its bare value would not say enough. */
const FIELDS: Readonly<Record<string, (value: unknown, around: unknown) => string>> = {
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
  activeMinutes: 'hands-on time',
  minutes: 'time',
  maxMinutes: 'longest wait',
  target: 'target temperature',
  safeMinimum: 'safe minimum',
  endText: 'what to do when it ends',
  serves: 'how many it serves',
};

const labelOf = (key: string): string =>
  LABELS[key] ?? key.replaceAll(/([A-Z])/g, ' $1').toLowerCase();

function wholeItem(value: Json): string {
  if (typeof value['text'] === 'string') {
    const time = value['minutes'] ?? value['activeMinutes'];
    return time === undefined ? value['text'] : `${value['text']} (${minutes(time)})`;
  }
  const { quantity, unit, amount, item } = value;
  if (item !== undefined) {
    return [quantity ?? amount, unit, item].filter(Boolean).map(plainly).join(' ');
  }
  return Object.entries(value)
    .map(([key, inner]) => `${labelOf(key)}: ${describeValue(key, inner, value)}`)
    .join(', ');
}

export function describeValue(key: string, value: unknown, around?: unknown): string {
  if (value === undefined || value === null) return '';
  const field = FIELDS[key];
  if (field) return field(value, around);
  if (Array.isArray(value)) return value.map((item) => describeValue('', item)).join('\n');
  return isObject(value) ? wholeItem(value) : plainly(value);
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
  const show = (recipe: Recipe) =>
    describeValue(last, valueAt(recipe, path), around ? valueAt(recipe, around) : recipe);
  const step = keys[0] === 'steps' && before.steps.find(({ id }) => id === keys[1]);
  return {
    title: titleOf(before, keys, after),
    target: step
      ? { level: 'step', id: `${before.id}/${step.id}` }
      : { level: 'recipe', id: before.id },
    before: show(before),
    after: show(after),
  };
}
