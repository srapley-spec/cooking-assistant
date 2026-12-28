/** What a recipe page shows, worked out once for the app, the generated page and the text copy. */
import type { Ingredient, Recipe, RecipeMap, Step } from '@cooking-assistant/core';
import type { IngredientGroup } from '../components/ingredient-list.tsx';
import type { MethodStage, MethodStep } from '../components/method-list.tsx';
import type { Flag } from '../components/status-flag.tsx';
import { formatMinutes, formatSetting, formatTemperature } from '../format/measures.ts';
import { formatIngredient, formatQuantity } from '../format/quantity.ts';
import { count, inWords, readable } from '../format/words.ts';
import { recipePath } from '../routes.ts';

export interface RecipeSection {
  id: string;
  name: string;
  href: string;
  note: string | undefined;
  groups: IngredientGroup[];
  stages: MethodStage[];
}

export interface RecipeViewModel extends RecipeSection {
  kind: string;
  summary: string | undefined;
  facts: string[];
  contains: string | undefined;
  choices: { label: string; options: { label: string; detail: string | undefined }[] }[];
  parts: RecipeSection[];
  gaps: string[];
  source: { text: string; url: string | undefined; note: string | undefined };
}

type Status = Ingredient['status'];

function flagFor(status: Status): Flag | undefined {
  if (status === 'planned') return { tone: 'planned', text: 'Planned' };
  if (status === 'not-recorded') return { tone: 'neutral', text: 'Not recorded' };
  return undefined;
}

/** "Doneness: Crunchy", for something that applies only when that option is chosen. */
function conditions({ choices = [] }: Recipe, when: Step['when']): string[] {
  return Object.entries(when ?? {}).map(([choiceId, optionId]) => {
    const choice = choices.find(({ id }) => id === choiceId);
    const option = choice?.options.find(({ id }) => id === optionId);
    return `${choice?.label ?? readable(choiceId)}: ${option?.label ?? readable(optionId)}`;
  });
}

function groupIngredients(recipe: Recipe): IngredientGroup[] {
  const names = [...new Set(recipe.ingredients.map(({ group }) => group ?? null))];
  return names.map((name) => ({
    name,
    rows: recipe.ingredients
      .filter(({ group }) => (group ?? null) === name)
      .map((ingredient) => ({
        id: ingredient.id,
        quantity: formatQuantity(ingredient),
        line: formatIngredient(ingredient),
        item: ingredient.optional ? `${ingredient.item}, optional` : ingredient.item,
        note: [ingredient.pack, ingredient.note, ...conditions(recipe, ingredient.when)]
          .filter(Boolean)
          .join('. '),
        flag: flagFor(ingredient.status),
      })),
  }));
}

function stepFacts(recipe: Recipe, step: Step): string[] {
  const length = step.minutes ?? step.activeMinutes;
  return [
    ...conditions(recipe, step.when),
    length === undefined ? undefined : formatMinutes(length),
    step.equipment && readable(step.equipment),
    step.setting && formatSetting(step.setting),
    ...(step.probes ?? []).map(({ place, target }) =>
      target === undefined ? place : `${formatTemperature(target)} in the ${place}`,
    ),
    step.repeat && `${count(step.repeat.times, 'time')} in a row`,
  ].filter((fact): fact is string => Boolean(fact));
}

const toMethodStep = (recipe: Recipe, step: Step): MethodStep => ({
  id: step.id,
  text: step.text,
  detail: step.detail ?? [],
  facts: stepFacts(recipe, step),
  flag: flagFor(step.status),
});

/** Steps under their stages, in method order. Steps before or between stages stand on their own. */
function groupSteps(recipe: Recipe): MethodStage[] {
  const stages: (MethodStage & { id: string | undefined })[] = [];
  for (const step of recipe.steps) {
    const current = stages.at(-1);
    if (current && current.id === step.stage) {
      current.steps.push(toMethodStep(recipe, step));
      continue;
    }
    const stage = recipe.stages?.find(({ id }) => id === step.stage);
    stages.push({
      id: step.stage,
      name: stage?.label ?? null,
      when: stage?.when ?? null,
      steps: [toMethodStep(recipe, step)],
    });
  }
  return stages;
}

const toSection = (recipe: Recipe, note?: string): RecipeSection => ({
  id: recipe.id,
  name: recipe.name,
  href: recipePath(recipe.id),
  note,
  groups: groupIngredients(recipe),
  stages: groupSteps(recipe),
});

function toSource({ source }: Recipe): RecipeViewModel['source'] {
  return {
    text: [source.title, source.publisher].filter(Boolean).join(', '),
    url: source.url,
    note: source.note,
  };
}

export function toRecipeView(recipe: Recipe, recipes: RecipeMap): RecipeViewModel {
  const parts = (recipe.parts ?? []).flatMap(({ recipe: id, note }) => {
    const part = recipes[id];
    return part ? [toSection(part, note)] : [];
  });
  return {
    ...toSection(recipe),
    kind: parts.length === 0 ? 'Recipe' : `Recipe · ${count(parts.length, 'part')}`,
    summary: recipe.summary,
    facts: [
      `Serves ${recipe.serves}`,
      ...(recipe.diet ?? []).map(readable),
      ...(recipe.equipment ?? []).map(readable),
    ],
    contains: recipe.contains?.length ? `Contains ${inWords(recipe.contains)}.` : undefined,
    choices: (recipe.choices ?? []).map(({ label, options }) => ({
      label,
      options: options.map((option) => ({ label: option.label, detail: option.detail })),
    })),
    parts,
    gaps: (recipe.gaps ?? []).map(({ text }) => readable(text)),
    source: toSource(recipe),
  };
}
