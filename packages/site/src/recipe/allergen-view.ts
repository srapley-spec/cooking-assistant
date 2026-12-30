/**
 * What is said about allergens, wherever a recipe is shown. "Not checked" is never left unsaid on a
 * recipe. A list says it once, under the rows, and not on each of them.
 */
import {
  allergenInDish,
  allergenInRecipe,
  ALLERGENS,
  foodsNaming,
  isOnlyParts,
  sayWay,
  wayIn,
  wayInDish,
  type Allergen,
  type AllergenFilter,
  type AllergenFinding,
  type AllergenStatus,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import type { Option } from '../components/choices.tsx';
import type { Flag, FlagTone } from '../components/status-flag.tsx';
import { count, inWords } from '../format/words.ts';

export interface AllergenTag {
  id: string;
  free: string;
  isFree: boolean;
  flag: Flag;
  detail: string;
  /** Only on a recipe that has it, and that says how to make it without. */
  way: AllergenWay | undefined;
}

/** The footnote that says how a recipe can be made without an allergen it has. */
export interface AllergenWay {
  /** Where the footnote is on the page. */
  anchor: string;
  flag: Flag;
  title: string;
  lines: string[];
  /** What stays true whichever recipe it is. */
  warning: string;
}

const TONES: Record<AllergenStatus, FlagTone> = {
  free: 'done',
  contains: 'safety',
  unchecked: 'unconfirmed',
};

const TEXTS: Record<AllergenStatus, (allergen: Allergen) => string> = {
  free: ({ free }) => `${free.charAt(0).toUpperCase()}${free.slice(1)}`,
  contains: ({ name }) => `Contains ${name}`,
  unchecked: ({ name }) => `Not checked for ${name}`,
};

const toFlag = (status: AllergenStatus, allergen: Allergen): Flag => ({
  tone: TONES[status],
  text: TEXTS[status](allergen),
});

const BRANDS = 'Brands differ, so read the packets you use, and keep it apart from other food.';

/** Why it is said, or what to look at first. */
function reasonFor(
  { status, foods, isClaimed }: AllergenFinding,
  { free }: Allergen,
  parts: string[] = [],
): string {
  if (status === 'free') {
    const cleared = foods.length > 0 && `They say there is none in: ${inWords(foods)}.`;
    return ['Somebody has checked the ingredients.', cleared, BRANDS].filter(Boolean).join(' ');
  }
  if (status === 'contains') return `It is in: ${inWords(foods)}.`;
  return [
    isClaimed && `The recipe says it is ${free}, but nobody has checked.`,
    foods.length > 0 && `Read the packet for: ${inWords(foods)}.`,
    !isClaimed && foods.length === 0 && 'Nothing in it stands out, but nobody has checked.',
    parts.length > 0 && `Parts to check: ${inWords(parts)}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

const canBeMade = ({ free }: Allergen): Flag => ({
  tone: 'footnote',
  text: `Can be made ${free}`,
});

/** What the footnote says, or nothing where any part of the dish could not be made without it. */
function toWay(recipe: Recipe, recipes: RecipeMap, allergen: Allergen): AllergenWay | undefined {
  const found = wayInDish(recipe, recipes, allergen);
  if (!found) return undefined;
  const { ways, check } = found;
  const { parts } = allergenInDish(recipe, recipes, allergen);
  const { free, name } = allergen;
  return {
    anchor: `${recipe.id}-${free}`,
    flag: canBeMade(allergen),
    title: `To make it ${free}`,
    lines: [
      ...ways.flatMap((way) =>
        sayWay(way).map((line) => (way.recipe === recipe ? line : `${way.recipe.name}: ${line}`)),
      ),
      ...(check.length > 0 ? [`Read the packet for: ${inWords(check)}.`] : []),
      ...(parts.length > 0 ? [`Parts nobody has checked: ${inWords(parts)}.`] : []),
    ],
    warning: `As written it contains ${name}, so do all of this. ${BRANDS}`,
  };
}

/** "Can be made gluten-free", for a row in a list. */
export const canBeMadeIn = (recipe: Recipe, recipes: RecipeMap): Flag[] =>
  ALLERGENS.filter((allergen) => wayInDish(recipe, recipes, allergen)).map(canBeMade);

export const toAllergenTags = (recipe: Recipe, recipes: RecipeMap): AllergenTag[] =>
  ALLERGENS.map((allergen) => {
    const found = allergenInDish(recipe, recipes, allergen);
    return {
      ...{ id: allergen.id, free: allergen.free, isFree: found.status === 'free' },
      flag: toFlag(found.status, allergen),
      detail: reasonFor(found, allergen, found.parts),
      way: toWay(recipe, recipes, allergen),
    };
  });

/** The same in a word or two. */
export const allergenTags = (recipe: Recipe, recipes: RecipeMap): string[] =>
  toAllergenTags(recipe, recipes).flatMap(({ flag, way }) =>
    way ? [flag.text, way.flag.text] : [flag.text],
  );

const statusIn = (recipe: Recipe, recipes: RecipeMap, allergen: Allergen): AllergenStatus =>
  allergenInDish(recipe, recipes, allergen).status;

/** Only what is known, for a row in a list. The list says what silence means: `unsaidText`. */
export const knownAllergens = (recipe: Recipe, recipes: RecipeMap): string[] =>
  ALLERGENS.flatMap((allergen) => {
    const status = statusIn(recipe, recipes, allergen);
    return status === 'unchecked' ? [] : [TEXTS[status](allergen)];
  });

/** What it means that some rows of a list say nothing, so that it is never taken for "free of it". */
export function unsaidText(listed: readonly Recipe[], recipes: RecipeMap): string | undefined {
  const unsaid = ALLERGENS.filter((allergen) =>
    listed.some((recipe) => statusIn(recipe, recipes, allergen) === 'unchecked'),
  );
  if (unsaid.length === 0) return undefined;
  const names = inWords(unsaid.map(({ name }) => name));
  return `Where nothing is said about ${names}, nobody has checked the recipe for it.`;
}

/** One allergen of one recipe, for a person to say it is free of it. */
export interface AllergenCheck extends AllergenTag {
  name: string;
  /** Not while the recipe itself lists it among what it contains. */
  canDeclare: boolean;
  /** Ingredients whose names say they have it. A person has to say of each that it does not. */
  named: string[];
  /** It has the allergen, and nothing says how to make it without. */
  canAsk: boolean;
  /** Why what is written about making it without is not shown. */
  gap: string | undefined;
}

/** Something a person has to take off the list of what it contains before anything else. */
const isListed = (recipe: Recipe, allergen: Allergen): boolean =>
  allergenInRecipe({ ...recipe, ingredients: [] }, allergen).status === 'contains';

/** Nothing for a dish that only gathers its parts: each part is checked on its own. */
export const toAllergenChecks = (recipe: Recipe | undefined): AllergenCheck[] =>
  !recipe || isOnlyParts(recipe)
    ? []
    : ALLERGENS.map((allergen) => {
        const found = allergenInRecipe(recipe, allergen);
        const way = wayIn(recipe, allergen);
        const isShort = way !== undefined && way.gaps.length > 0;
        return {
          ...{ id: allergen.id, name: allergen.name, free: allergen.free },
          isFree: found.status === 'free',
          canDeclare: found.status !== 'free' && !isListed(recipe, allergen),
          named: foodsNaming(recipe, allergen),
          flag: toFlag(found.status, allergen),
          detail: reasonFor(found, allergen),
          way: undefined,
          canAsk: found.status === 'contains' && (!way || isShort),
          gap: isShort
            ? `How to make it ${allergen.free} is not shown, because it leaves ${allergen.name} in: ${inWords(way.gaps)}.`
            : undefined,
        };
      });

/** The filters there are, by how each is written in the address. */
const FILTERS = ALLERGENS.flatMap((allergen) =>
  (['free', 'unchecked'] as const).map((status) => ({
    written: status === 'free' ? allergen.free : `${allergen.id}-unchecked`,
    label: TEXTS[status](allergen),
    filter: { id: allergen.id, status } satisfies AllergenFilter,
  })),
);

export const ALLERGEN_OPTIONS: Option[] = [
  { id: '', label: 'All' },
  ...FILTERS.map(({ written, label }) => ({ id: written, label })),
];

export const readAllergenFilter = (written: string | null): AllergenFilter | undefined =>
  FILTERS.find((one) => one.written === written)?.filter;

export const writeAllergenFilter = (filter: AllergenFilter | undefined): string | undefined =>
  FILTERS.find((one) => one.filter.id === filter?.id && one.filter.status === filter.status)
    ?.written;

/** How many recipes might belong in the list if somebody checked them. */
export function uncheckedText(
  filter: AllergenFilter | undefined,
  recipes: RecipeMap,
): string | undefined {
  const allergen = ALLERGENS.find(({ id }) => id === filter?.id);
  if (!allergen || filter?.status !== 'free') return undefined;
  const unchecked = Object.values(recipes).filter(
    (recipe) => statusIn(recipe, recipes, allergen) === 'unchecked',
  ).length;
  if (unchecked === 0) return undefined;
  return `Only what somebody has checked. Not checked for ${allergen.name} yet: ${count(unchecked, 'recipe')}.`;
}
