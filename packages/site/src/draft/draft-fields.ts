/** Which parts of a draft can be corrected, and what they are called on screen. */
import type { Ingredient, Recipe, Step } from '@cooking-assistant/core';
import { valueAt } from '@cooking-assistant/core';

export type FieldKind = 'words' | 'number' | 'lines';

export interface DraftField {
  /** Where it is in the draft, such as `recipe/steps/simmer/minutes`. */
  path: string;
  label: string;
  kind: FieldKind;
  value: string;
}

type Shape = [key: string, label: string, kind: FieldKind];

const asText = (value: unknown): string => {
  if (Array.isArray(value)) return value.join('\n');
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
};

const toFields = (item: object, under: string, shapes: Shape[]): DraftField[] =>
  shapes.map(([key, label, kind]) => ({
    path: `${under}/${key}`,
    label,
    kind,
    value: asText(valueAt(item, key)),
  }));

/** An amount in words, such as "to taste", takes the place of a number and a unit. */
export function ingredientFields(ingredient: Ingredient, under: string): DraftField[] {
  const amount: Shape[] =
    ingredient.amount === undefined
      ? [
          ['quantity', 'Quantity', 'number'],
          ['unit', 'Unit', 'words'],
        ]
      : [['amount', 'Amount', 'words']];
  return toFields(ingredient, under, [
    ...amount,
    ['item', 'Ingredient', 'words'],
    ['note', 'Note', 'words'],
  ]);
}

function lengthShapes({ kind, minutes, activeMinutes, maxMinutes }: Step): Shape[] {
  const shapes: Shape[] = [];
  if (typeof minutes === 'object') {
    shapes.push(['minutes/min', 'Minutes, at least', 'number']);
    shapes.push(['minutes/max', 'Minutes, at most', 'number']);
  } else if (kind === 'fixed' || minutes !== undefined) {
    shapes.push(['minutes', 'Minutes', 'number']);
  }
  if (activeMinutes !== undefined) shapes.push(['activeMinutes', 'Minutes of work', 'number']);
  if (maxMinutes !== undefined) shapes.push(['maxMinutes', 'Longest it can wait', 'number']);
  return shapes;
}

const probeShapes = ({ probes = [] }: Step): Shape[] =>
  probes.flatMap(({ place, target, safeMinimum }, index): Shape[] => {
    const shapes: Shape[] = [];
    if (target !== undefined) {
      shapes.push([`probes/${index}/target`, `Target in the ${place}, °C`, 'number']);
    }
    if (safeMinimum !== undefined) {
      shapes.push([`probes/${index}/safeMinimum`, `Safe minimum in the ${place}, °C`, 'number']);
    }
    return shapes;
  });

export function stepFields(step: Step, under: string): DraftField[] {
  return toFields(step, under, [
    ['text', 'What to do', 'words'],
    ['detail', 'Method, one line each', 'lines'],
    ...lengthShapes(step),
    ...(step.setting?.temperature === undefined
      ? []
      : [['setting/temperature', 'Oven temperature, °C', 'number'] satisfies Shape]),
    ...probeShapes(step),
  ]);
}

type WrittenWay = NonNullable<Recipe['canBeMadeFree']>[number];

/** How it can be made without an allergen: each swap by the ingredient it is for, then the notes. */
export function wayFields({ ingredients }: Recipe, way: WrittenWay, under: string): DraftField[] {
  const itemOf = (id: string) => ingredients.find((one) => one.id === id)?.item ?? id;
  return toFields(way, under, [
    ...way.swaps.map(({ ingredient }, index): Shape => [
      `swaps/${index}/use`,
      `Instead of ${itemOf(ingredient)}. Empty means leave it out`,
      'words',
    ]),
    ['notes', 'What else changes, one line each', 'lines'],
  ]);
}

export const recipeFields = (recipe: object, under: string): DraftField[] =>
  toFields(recipe, under, [
    ['name', 'Name', 'words'],
    ['summary', 'In a sentence', 'words'],
    ['serves', 'Serves', 'number'],
  ]);
