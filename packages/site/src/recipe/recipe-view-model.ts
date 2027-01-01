/** What a recipe page shows, worked out once for the app, the generated page and the text copy. */
import {
  flatten,
  isMadeUp,
  resolveRecipe,
  otherDiets,
  type Recipe,
  type RecipeMap,
  type Step,
} from '@cooking-assistant/core';
import type { IngredientGroup } from '../components/ingredient-list.tsx';
import type { MethodStage, MethodStep } from '../components/method-list.tsx';
import { certaintyFlag } from '../format/certainty.ts';
import { formatHeat, formatMinutes, formatSetting, formatTemperature } from '../format/measures.ts';
import { formatIngredient, formatQuantity } from '../format/quantity.ts';
import { count, inWords, readable } from '../format/words.ts';
import { toAllergenTags, type AllergenTag } from './allergen-view.ts';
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
  /** The assistant wrote it, rather than reading it somewhere. */
  madeUp: boolean;
  facts: string[];
  /** What it is cooked with, and each way that is set: "Main oven: 180°C fan". */
  equipment: string[];
  /** Said of every recipe, checked or not. */
  allergens: AllergenTag[];
  contains: string | undefined;
  choices: { label: string; options: { label: string; detail: string | undefined }[] }[];
  parts: RecipeSection[];
  gaps: string[];
  source: { text: string; url: string | undefined; note: string | undefined };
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
        flag: certaintyFlag(ingredient.status),
      })),
  }));
}

const WHEN: Record<NonNullable<Step['ahead']>, string> = {
  'day-before': 'the day before',
  morning: 'that morning',
};

/** When it is done, or could be, if that is not with the rest of the cooking. */
function early({ anchor, ahead }: Step): string | undefined {
  if (ahead) return `Can be done ${WHEN[ahead]}`;
  return anchor?.only && anchor.to !== 'serve' ? `Do this ${WHEN[anchor.to]}` : undefined;
}

export function stepFacts(recipe: Recipe, step: Step): string[] {
  const length = step.minutes ?? step.activeMinutes;
  return [
    ...conditions(recipe, step.when),
    length === undefined ? undefined : formatMinutes(length),
    step.equipment && readable(step.equipment),
    step.setting && formatSetting(step.setting),
    ...(step.probes ?? []).map(({ place, target }) =>
      target === undefined ? place : `${formatTemperature(target)} in the ${place}`,
    ),
    early(step),
    step.repeat && `${count(step.repeat.times, 'time')} in a row`,
  ].filter((fact): fact is string => Boolean(fact));
}

const toMethodStep = (recipe: Recipe, step: Step): MethodStep => ({
  id: step.id,
  text: step.text,
  detail: step.detail ?? [],
  facts: stepFacts(recipe, step),
  flag: certaintyFlag(step.status),
});

/** In the order it is needed, its parts first. What the recipe only lists comes after that. */
function equipmentOf(recipes: Recipe[]): string[] {
  const settings = new Map<string, Set<string>>();
  const settingsOf = (id: string) => {
    const known = settings.get(id) ?? new Set<string>();
    settings.set(id, known);
    return known;
  };
  for (const { equipment, setting } of recipes.flatMap(({ steps }) => steps)) {
    if (!equipment) continue;
    const known = settingsOf(equipment);
    const heat = setting && (formatHeat(setting) || setting.note);
    if (heat) known.add(heat);
  }
  recipes.flatMap(({ equipment = [] }) => equipment).forEach(settingsOf);
  return [...settings].map(([id, known]) =>
    [readable(id), [...known].join(', then ')].filter(Boolean).join(': '),
  );
}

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

type LinkTo = (id: string) => string;

const toSection = (recipe: Recipe, linkTo: LinkTo, note?: string): RecipeSection => ({
  id: recipe.id,
  name: recipe.name,
  href: linkTo(recipe.id),
  note,
  groups: groupIngredients(recipe),
  stages: groupSteps(recipe),
});

/** Only a web address may become a link: this page shares its origin with the sign-in token. */
export const webAddress = (url: string | undefined): string | undefined =>
  url && /^https?:\/\//i.test(url) ? url : undefined;

function toSource({ source }: Recipe): RecipeViewModel['source'] {
  return {
    text: [source.title, source.publisher].filter(Boolean).join(', '),
    url: webAddress(source.url),
    note: source.note,
  };
}

/** Everything the recipe is made of, at every depth, each once, parts before what uses them. */
function partsOf(recipe: Recipe, recipes: RecipeMap): Recipe[] {
  const resolution = resolveRecipe(recipe.id, { ...recipes, [recipe.id]: recipe });
  if (!resolution.ok) throw new Error(resolution.errors.map(({ message }) => message).join('. '));
  const all = new Set(flatten(resolution.resolved).map((resolved) => resolved.recipe));
  all.delete(recipe);
  return [...all];
}

/** `linkTo` says where a recipe opens. Without it, each has a page of its own. */
export function toRecipeView(
  recipe: Recipe,
  recipes: RecipeMap,
  linkTo: LinkTo = recipePath,
): RecipeViewModel {
  const inside = partsOf(recipe, recipes);
  const noteOn = (id: string) => recipe.parts?.find((part) => part.recipe === id)?.note;
  const parts = inside.map((part) => toSection(part, linkTo, noteOn(part.id)));
  const contains = [...new Set([recipe, ...inside].flatMap((one) => one.contains ?? []))];
  /** What comes from a part says which, because the dish may have the same choice or gap itself. */
  const named = (from: Recipe, text: string) => (from === recipe ? text : `${from.name}: ${text}`);
  return {
    ...toSection(recipe, linkTo),
    kind: parts.length === 0 ? 'Recipe' : `Recipe · ${count(parts.length, 'part')}`,
    summary: recipe.summary,
    madeUp: isMadeUp(recipe),
    facts: [`Serves ${recipe.serves}`, ...otherDiets(recipe).map(readable)],
    equipment: equipmentOf([...inside, recipe]),
    allergens: toAllergenTags(recipe, recipes),
    contains: contains.length > 0 ? `Contains ${inWords(contains)}.` : undefined,
    choices: [recipe, ...inside].flatMap((one) =>
      (one.choices ?? []).map(({ label, options }) => ({
        label: named(one, label),
        options: options.map((option) => ({ label: option.label, detail: option.detail })),
      })),
    ),
    parts,
    gaps: [recipe, ...inside].flatMap((one) =>
      (one.gaps ?? []).map(({ text }) => named(one, readable(text))),
    ),
    source: toSource(recipe),
  };
}
