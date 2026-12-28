/** Every change that can be made to the list of what the kitchen has. */
import type { Kitchen } from '@cooking-assistant/core';
import { newId } from '../format/ids.ts';
import { readable } from '../format/words.ts';

export type Equipment = Kitchen['equipment'][number];

/** What can be written about one piece. An empty box means it is not known. */
export interface EquipmentWords {
  label: string;
  model: string;
  notes: string;
  /** Separated by commas. */
  modes: string;
}

const change = (kitchen: Kitchen, id: string, to: (one: Equipment) => Equipment): Kitchen => ({
  ...kitchen,
  equipment: kitchen.equipment.map((one) => (one.id === id ? to(one) : one)),
});

export const idFor = ({ equipment }: Kitchen, label: string): string =>
  newId(
    label,
    equipment.map(({ id }) => id),
  );

export const addEquipment = (kitchen: Kitchen, label: string): Kitchen => ({
  ...kitchen,
  equipment: [...kitchen.equipment, { id: idFor(kitchen, label), label }],
});

/** Adds a piece under the name recipes use for it, so that the plan can find it. */
export const addNamed = (kitchen: Kitchen, id: string): Kitchen => ({
  ...kitchen,
  equipment: [...kitchen.equipment, { id, label: readable(id) }],
});

export const removeEquipment = (kitchen: Kitchen, id: string): Kitchen => ({
  ...kitchen,
  equipment: kitchen.equipment.filter((one) => one.id !== id),
});

export const wordsOf = ({ label, id, model, notes, modes }: Equipment): EquipmentWords => ({
  label: label ?? readable(id),
  model: model ?? '',
  notes: notes ?? '',
  modes: modes?.join(', ') ?? '',
});

const listed = (text: string): string[] =>
  text
    .split(',')
    .map((one) => one.trim())
    .filter(Boolean);

/** Only what was filled in is kept, so an empty box never becomes an empty fact. */
export const describeEquipment = (kitchen: Kitchen, id: string, words: EquipmentWords): Kitchen =>
  change(kitchen, id, ({ alsoFor, capacity }) => {
    const { model, notes } = words;
    const modes = listed(words.modes);
    const written = Object.entries({ label: words.label, model, notes })
      .map(([name, text]) => [name, text.trim()] as const)
      .filter(([, text]) => text !== '');
    return {
      id,
      ...(alsoFor && { alsoFor }),
      ...(capacity !== undefined && { capacity }),
      ...(modes.length > 0 && { modes }),
      ...(Object.fromEntries(written) as Partial<Pick<Equipment, 'label' | 'model' | 'notes'>>),
    };
  });

export const setCapacity = (kitchen: Kitchen, id: string, capacity: number): Kitchen =>
  change(kitchen, id, (one) => ({ ...one, capacity }));

/** Lets one piece stand in for another name that recipes use. */
export const setAlsoFor = (kitchen: Kitchen, id: string, name: string, on: boolean): Kitchen =>
  change(kitchen, id, ({ alsoFor = [], ...one }) => {
    const others = alsoFor.filter((other) => other !== name);
    const names = on ? [...others, name] : others;
    return names.length === 0 ? one : { ...one, alsoFor: names };
  });

export const setProbes = (kitchen: Kitchen, probes: number): Kitchen => ({ ...kitchen, probes });
