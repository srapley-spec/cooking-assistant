/**
 * Whether a recipe is free of an allergen. Only a person's word makes it so: the words of a recipe
 * can show that something is in it, and never that it is not. Which allergens there are, and the
 * foods each is found in, is data.
 */
import written from '../data/allergens.json' with { type: 'json' };
import { flatten, resolveRecipe } from '../meal/resolve.ts';
import { isSame, names, namesExactly, plainDashes } from '../people/words.ts';
import type { Ingredient, Recipe, RecipeMap } from '../types.ts';

export interface Allergen {
  id: string;
  /** As it reads in a sentence: "contains gluten". */
  name: string;
  /** How a recipe claims it in `diet`. A claim is never shown as something checked. */
  free: string;
  /** Foods that have it, unless they say they are free of it. */
  contains: string[];
  /** Foods that may have it, so the packet has to be read. */
  check: string[];
  /** Foods whose names hold one of the words above and do not have it. */
  safe: string[];
  sources: string[];
}

export const ALLERGENS: readonly Allergen[] = written;

export type AllergenStatus = 'free' | 'contains' | 'unchecked';

export interface AllergenFinding {
  status: AllergenStatus;
  /**
   * What it is in, or what to look at first. For a recipe that is free of it, what a person said
   * it is not in, though the name looks like it. Empty when no word gives a reason.
   */
  foods: string[];
  /** The recipe says it is free of it, and nobody has checked. */
  isClaimed: boolean;
}

export interface DishFinding extends AllergenFinding {
  /** Parts of the dish that nobody has checked. */
  parts: string[];
}

const phrase = (words: string, around: (one: string) => string = (one) => one): RegExp =>
  new RegExp(around(words.split(/[\s-]+/).join(String.raw`[\s-]+`)), 'giu');

const wholeWords = (one: string) => String.raw`(?<!\p{L})${one}s?(?!\p{L})`;

const without = (text: string, foods: readonly string[]): string =>
  foods
    .toSorted((a, b) => b.length - a.length)
    .reduce((left, food) => left.replace(phrase(food, wholeWords), ' '), text);

/** "Flour (gluten-free)" and "flour, gluten-free" are said of the flour, so they stay with it. */
const joinClaim = (text: string, free: string): string =>
  text.replace(
    phrase(free, (one) => String.raw`\s*[,;(]\s*(${one})\s*\)?\s*(?=[,;)]|$)`),
    ' $1 ',
  );

/** What turns the words after it round: "not gluten-free", "isn't certified gluten-free". */
const DENIED = String.raw`(?<!(?<!\p{L})(?:(?:non|not|never|no|nor|cannot|without|unless|than|instead\s+of)|(?:is|are|was|were|does|do|did|has|have|ca|wo)n[’']?t)[\s-]+(?:\p{L}+[\s-]+){0,2})`;

/** Past one of these, a sentence has gone on to another food. */
const MOVES_ON =
  /^(?:plus|of|in|on|into|onto|over|under|from|for|to|by|as|at|then|not|no|without|than)$/i;

/** Stands where a claim was, or a food that a claim is about. */
const CLAIM = '*';
const CLEARED = '~';
const FURTHEST_WORD = 3;

/** Which of these words are, or are part of, a food on the lists. */
function listedWords(words: string[], { contains, check }: Allergen): boolean[] {
  const listed = words.map(() => false);
  for (const term of [...contains, ...check]) {
    const size = term.split(/[\s-]+/).length;
    words.forEach((_, at) => {
      if (namesExactly(words.slice(at, at + size).join(' '), term))
        listed.fill(true, at, at + size);
    });
  }
  return listed;
}

const isBetween = (word = CLAIM): boolean => word !== CLAIM && !MOVES_ON.test(word);

/** Takes out the one food a claim is about: the next one named, or the one before if it ends there. */
function clearClaimed(text: string, allergen: Allergen): string {
  const claims = phrase(allergen.free, (one) => DENIED + wholeWords(one));
  const words = text.replace(claims, ` ${CLAIM} `).split(/\s+/).filter(Boolean);
  const listed = listedWords(words, allergen);
  words.forEach((word, at) => {
    if (word !== CLAIM) return;
    const way = at === words.length - 1 ? -1 : 1;
    let next = at + way;
    while (Math.abs(next - at) <= FURTHEST_WORD && !listed[next] && isBetween(words[next])) {
      next += way;
    }
    // A word said twice is a second food: "gluten-free flour wheat flour".
    const said = new Set<string | undefined>();
    for (; listed[next] && !said.has(words[next]); next += way) {
      said.add(words[next]);
      words[next] = CLEARED;
    }
  });
  return words.join(' ');
}

/** One food at a time, so that "flour or gluten-free flour" is still flour. */
const foodsNotFree = (text: string, allergen: Allergen): string[] =>
  joinClaim(plainDashes(text), allergen.free)
    .split(/[,;:./&+()]|\b(?:and|or|with)\b/i)
    .map((food) => clearClaimed(food, allergen));

function looksLike(text: string, allergen: Allergen): AllergenStatus | undefined {
  const foods = foodsNotFree(text, allergen).map((food) => without(food, allergen.safe));
  const isNamed = (list: readonly string[], among: string[]) =>
    among.some((food) => list.some((term) => namesExactly(food, term)));
  if (
    isNamed(
      allergen.contains,
      foods.map((food) => without(food, allergen.check)),
    )
  ) {
    return 'contains';
  }
  return isNamed(allergen.check, foods) ? 'unchecked' : undefined;
}

/** A dish that only gathers its parts has nothing of its own to declare. */
export const isOnlyParts = ({ ingredients, parts = [] }: Recipe): boolean =>
  ingredients.length === 0 && parts.length > 0;

const claimsFree = ({ diet = [] }: Recipe, { free }: Allergen): boolean =>
  diet.some((entry) => isSame(entry, free));

export const inWordsOf = ({ item, note = '' }: Ingredient, { free }: Allergen) =>
  isSame(note, free)
    ? [{ food: item, text: `${item}, ${note}` }]
    : [
        { food: item, text: item },
        { food: `${item} (${note})`, text: note },
      ];

type Words = ReturnType<typeof inWordsOf>;

const foodsThat = (status: AllergenStatus, words: Words, allergen: Allergen): string[] => [
  ...new Set(
    words.filter(({ text }) => looksLike(text, allergen) === status).map(({ food }) => food),
  ),
];

/** Ingredients whose names say they have it. A person who has read the packets may know better. */
export const foodsNaming = ({ ingredients }: Recipe, allergen: Allergen): string[] =>
  foodsThat(
    'contains',
    ingredients.flatMap((one) => inWordsOf(one, allergen)),
    allergen,
  );

/** What the recipe itself lists, among what it contains, that has it: "gluten", "wheat". */
export const listedAsHaving = ({ contains = [] }: Recipe, allergen: Allergen): string[] =>
  foodsThat(
    'contains',
    contains.map((entry) => ({ food: entry, text: entry })),
    allergen,
  );

/** What this recipe says of itself. What its parts say is theirs. */
export function allergenInRecipe(recipe: Recipe, allergen: Allergen): AllergenFinding {
  const cleared = (recipe.checkedFoods ?? [])
    .filter((one) => one.allergen === allergen.id)
    .map(({ food }) => food);
  const declared = (recipe.contains ?? []).map((entry) => ({ food: entry, text: entry }));
  const words = recipe.ingredients.flatMap((one) => inWordsOf(one, allergen));
  const named = foodsNaming(recipe, allergen);
  const has = [
    ...new Set([
      ...listedAsHaving(recipe, allergen),
      ...named.filter((food) => !cleared.includes(food)),
    ]),
  ];
  if (has.length > 0) return { status: 'contains', foods: has, isClaimed: false };
  if (recipe.checkedFree?.includes(allergen.id) || isOnlyParts(recipe)) {
    return { status: 'free', foods: named, isClaimed: false };
  }
  return {
    status: 'unchecked',
    foods: foodsThat('unchecked', [...declared, ...words], allergen),
    isClaimed: claimsFree(recipe, allergen),
  };
}

/** The dish and everything in it, however deep, each once. Undefined if a part cannot be found. */
export function everyRecipeIn(recipe: Recipe, recipes: RecipeMap): Recipe[] | undefined {
  const resolution = resolveRecipe(recipe.id, { ...recipes, [recipe.id]: recipe });
  if (!resolution.ok) return undefined;
  return [...new Set(flatten(resolution.resolved).map((one) => one.recipe))];
}

/** The dish with everything in it, however deep. It is free only if every part of it is. */
export function allergenInDish(
  recipe: Recipe,
  recipes: RecipeMap,
  allergen: Allergen,
): DishFinding {
  const inside = everyRecipeIn(recipe, recipes);
  if (!inside) return { ...allergenInRecipe(recipe, allergen), status: 'unchecked', parts: [] };
  const all = inside.map((one) => ({
    recipe: one,
    ...allergenInRecipe(one, allergen),
  }));
  const having = (status: AllergenStatus) => all.filter((one) => one.status === status);
  const [status, those] =
    having('contains').length > 0
      ? (['contains', having('contains')] as const)
      : (['unchecked', having('unchecked')] as const);
  if (those.length === 0) {
    const foods = [...new Set(all.flatMap((one) => one.foods))];
    return { status: 'free', foods, isClaimed: false, parts: [] };
  }
  return {
    status,
    foods: [...new Set(those.flatMap(({ foods }) => foods))],
    isClaimed: those.some(({ isClaimed }) => isClaimed),
    parts: having('unchecked').flatMap((one) => (one.recipe === recipe ? [] : [one.recipe.name])),
  };
}

/** The allergen a need is about, whichever way it was entered: "gluten" or "gluten-free". */
export const allergenFor = (term: string): Allergen | undefined =>
  ALLERGENS.find(({ name, free }) => isSame(term, free) || names(term, name));

/** Takes "gluten-free" off a recipe with gluten in it or in its parts, as after a change of flour. */
export function withoutUntrueClaims(recipe: Recipe, recipes: RecipeMap): Recipe {
  const untrue = ALLERGENS.filter((one) =>
    [allergenInRecipe(recipe, one), allergenInDish(recipe, recipes, one)].some(
      ({ status }) => status === 'contains',
    ),
  );
  const { diet = [], ...rest } = recipe;
  const left = diet.filter((entry) => !untrue.some(({ free }) => isSame(entry, free)));
  if (left.length === diet.length) return recipe;
  return left.length > 0 ? { ...rest, diet: left } : rest;
}

/** The diets a recipe says it suits, but for claims about an allergen: those have their own tag. */
export const otherDiets = ({ diet = [] }: Recipe): string[] =>
  diet.filter((entry) => !ALLERGENS.some(({ free }) => isSame(entry, free)));
