import { lookup } from '../lookup.ts';
import type { Choices, Recipe, When } from '../types.ts';

/** For each choice, how many people have each option. */
export type Selection = Readonly<Record<string, Readonly<Record<string, number>>>>;

export interface Chosen {
  selection: Selection;
  /** Choices the plan did not make, and the option used instead. */
  assumed: { label: string; option: string }[];
}

/** What was chosen for a recipe. A choice nobody made uses its first option, and says so. */
export function chooseOptions(
  recipe: Recipe,
  plan: Choices | undefined,
  headCount: number,
): Chosen {
  const made = lookup(plan, recipe.id);
  const assumed: Chosen['assumed'] = [];
  const entries = (recipe.choices ?? []).map(({ id, label, options }) => {
    const chosen = lookup(made, id);
    if (typeof chosen === 'object') return [id, chosen] as const;
    const first = options[0];
    if (chosen === undefined && first) assumed.push({ label, option: first.label });
    return [id, { [chosen ?? first?.id ?? '']: headCount }] as const;
  });
  return { selection: Object.fromEntries(entries), assumed };
}

const countOf = (selection: Selection, choiceId: string, optionId: string) =>
  lookup(lookup(selection, choiceId), optionId) ?? 0;

/** Whether something limited to some options is needed by at least one person. */
export const applies = (when: When | undefined, selection: Selection): boolean =>
  Object.entries(when ?? {}).every(([choice, option]) => countOf(selection, choice, option) > 0);

export interface ChosenOption {
  choiceId: string;
  optionId: string;
  label: string;
  headCount: number;
}

/** The options something is limited to, with how many people have each. */
export const chosenOptions = (
  recipe: Recipe,
  when: When | undefined,
  selection: Selection,
): ChosenOption[] =>
  Object.entries(when ?? {}).map(([choiceId, optionId]) => ({
    choiceId,
    optionId,
    label:
      recipe.choices?.find(({ id }) => id === choiceId)?.options.find(({ id }) => id === optionId)
        ?.label ?? optionId,
    headCount: countOf(selection, choiceId, optionId),
  }));
