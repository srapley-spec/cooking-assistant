import type { Equipment, Kitchen, Setting } from '../types.ts';

/** The piece of equipment a recipe's name means in this kitchen. */
export const findEquipment = (kitchen: Kitchen, name: string): Equipment | undefined =>
  kitchen.equipment.find(({ id, alsoFor = [] }) => id === name || alsoFor.includes(name));

/** How many steps it can hold at once. */
export const capacityOf = (kitchen: Kitchen, name: string): number =>
  findEquipment(kitchen, name)?.capacity ?? 1;

/** Two steps can share a piece of equipment unless they ask for something different of it. */
export function settingsAgree(one: Setting | undefined, other: Setting | undefined): boolean {
  return (['mode', 'temperature'] as const).every(
    (field) =>
      one?.[field] === undefined || other?.[field] === undefined || one[field] === other[field],
  );
}
