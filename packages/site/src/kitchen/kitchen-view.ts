import type { Kitchen, RecipeMap } from '@cooking-assistant/core';
import type { Option } from '../components/choices.tsx';
import type { OpenRow } from '../components/open-rows.tsx';
import { readable } from '../format/words.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { wordsOf, type Equipment, type EquipmentWords } from './edit-kitchen.ts';

export interface EquipmentView {
  id: string;
  words: EquipmentWords;
  capacity: number;
  /** Other names recipes use that this piece answers to, or could. */
  standsFor: Option[];
  alsoFor: string[];
}

export interface KitchenView {
  probes: number;
  rows: OpenRow[];
  /** What recipes ask for that nothing listed answers to. */
  missing: Option[];
  open: EquipmentView | undefined;
}

const asOption = (id: string): Option => ({ id, label: readable(id) });

/** Everything any recipe asks for, by the name it uses. */
const askedFor = (recipes: RecipeMap): string[] =>
  [...new Set(Object.values(recipes).flatMap(({ equipment = [] }) => equipment))].sort();

const factsOf = ({ capacity, modes = [] }: Equipment): string =>
  [
    capacity !== undefined && capacity > 1 && `Holds ${capacity} things at once`,
    modes.length > 0 && modes.join(', '),
  ]
    .filter(Boolean)
    .join(' · ');

function toEquipmentView(one: Equipment, missing: string[]): EquipmentView {
  const { id, capacity = 1, alsoFor = [] } = one;
  return {
    id,
    words: wordsOf(one),
    capacity,
    alsoFor,
    standsFor: [...alsoFor, ...missing].map(asOption),
  };
}

export function toKitchenView(
  { equipment, probes }: Kitchen,
  recipes: RecipeMap,
  picked: string | undefined,
): KitchenView {
  const answered = new Set(equipment.flatMap(({ id, alsoFor = [] }) => [id, ...alsoFor]));
  const missing = askedFor(recipes).filter((name) => !answered.has(name));
  const open = equipment.find(({ id }) => id === picked);
  return {
    probes,
    missing: missing.map(asOption),
    rows: equipment.map((one) => ({
      id: one.id,
      name: one.label ?? readable(one.id),
      detail: [one.model, factsOf(one)].filter(Boolean).join(' · ') || 'No details yet',
      href: withQuery(ROUTES.kitchen, { id: one.id }),
    })),
    open: open && toEquipmentView(open, missing),
  };
}
