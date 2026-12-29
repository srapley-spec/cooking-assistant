import { allergenInDish, ALLERGENS, type AllergenStatus } from '../allergens/allergens.ts';
import { lookup } from '../lookup.ts';
import type { Course, Menu, Recipe, RecipeMap } from '../types.ts';
import { sortRecipes, type Library } from './library.ts';
import { mentions } from './text.ts';

/** Recipes a person has checked are free of an allergen, or those nobody has checked for it. */
export interface AllergenFilter {
  id: string;
  status: AllergenStatus;
}

export interface Filter {
  allergen?: AllergenFilter | undefined;
  text?: string | undefined;
  typeOfMeal?: string | undefined;
  timeOfYear?: string | undefined;
  /** Only recipes somebody here has cooked, or only those nobody has. */
  cooked?: boolean | undefined;
}

export interface ListedMenu {
  menu: Menu;
  /** Whether the menu itself is what was looked for, not only something on it. */
  isMatch: boolean;
  courses: { course: Course; dishes: Recipe[] }[];
}

export interface Listing {
  /** Every recipe, dish or part, the last one added first. */
  recipes: Recipe[];
  menus: ListedMenu[];
  /** Dishes on no menu. */
  looseDishes: Recipe[];
  dishes: Recipe[];
  /** Recipes other recipes are made of. One that is also on a menu is in both lists. */
  parts: Recipe[];
}

type Tagged = Pick<Menu, 'typeOfMeal' | 'timeOfYear'>;

const FIELDS = ['typeOfMeal', 'timeOfYear'] as const;

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/** By the day each was added. Those from the same day are in order of name; undated ones are last. */
const byNewest = (a: Recipe, b: Recipe) =>
  (b.source.captured ?? '').localeCompare(a.source.captured ?? '') || byName(a, b);

const filedUnder = (tagged: Tagged): string[] => FIELDS.flatMap((field) => tagged[field] ?? []);

const siteOf = (url: string | undefined): string =>
  /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(url ?? '')?.[1] ?? '';

/** The source's note is left out: it says how the recipe was kept, not where it is from. */
const cameFrom = ({ source: { title, publisher = '', url } }: Recipe): string[] => [
  title,
  publisher,
  siteOf(url),
];

/** A recipe's name and ingredients, and those of its parts. */
function contentsOf(recipe: Recipe, recipes: RecipeMap, seen: readonly string[] = []): string[] {
  const parts = (recipe.parts ?? [])
    .filter(({ recipe: id }) => !seen.includes(id))
    .flatMap(({ recipe: id }) => lookup(recipes, id) ?? []);
  return [
    recipe.name,
    ...recipe.ingredients.map(({ item }) => item),
    ...parts.flatMap((part) => contentsOf(part, recipes, [...seen, recipe.id])),
  ];
}

/** Everything a recipe is found by. Where a part is from and is filed says nothing of the dish. */
const textsOf = (recipe: Recipe, recipes: RecipeMap): string[] => [
  ...contentsOf(recipe, recipes),
  ...cameFrom(recipe),
  ...filedUnder(recipe),
];

const isIn = (tagged: readonly Tagged[], filter: Filter) =>
  FIELDS.every((field) => {
    const wanted = filter[field];
    return !wanted || tagged.some((item) => item[field]?.includes(wanted));
  });

const hasText = (texts: readonly string[], { text }: Filter) =>
  !text?.trim() || mentions(texts, text.trim());

function isSuited(recipe: Recipe, recipes: RecipeMap, { allergen: wanted }: Filter): boolean {
  if (!wanted) return true;
  const allergen = ALLERGENS.find(({ id }) => id === wanted.id);
  return !!allergen && allergenInDish(recipe, recipes, allergen).status === wanted.status;
}

/** A recipe is cooked unless it says that nobody has cooked it yet. */
export const isCooked = ({ untested }: Pick<Recipe, 'untested'>): boolean => !untested;

const isAsCooked = (recipe: Recipe, { cooked }: Filter): boolean =>
  cooked === undefined || isCooked(recipe) === cooked;

function listMenu(menu: Menu, recipes: RecipeMap, filter: Filter): ListedMenu | undefined {
  // A menu cannot be free of anything: only the dishes on it can.
  const isMatch =
    !filter.allergen && isIn([menu], filter) && hasText([menu.name, ...filedUnder(menu)], filter);
  const courses = menu.courses.map((course) => ({
    course,
    dishes: course.dishes
      .flatMap((id) => lookup(recipes, id) ?? [])
      .filter(
        (dish) =>
          isAsCooked(dish, filter) &&
          (isMatch ||
            (isIn([menu, dish], filter) &&
              hasText(textsOf(dish, recipes), filter) &&
              isSuited(dish, recipes, filter))),
      ),
  }));
  if (isMatch && filter.cooked === undefined) return { menu, isMatch, courses };
  const found = courses.filter(({ dishes }) => dishes.length > 0);
  return found.length > 0 ? { menu, isMatch, courses: found } : undefined;
}

/**
 * What the Recipes screen lists. A menu is kept if it matches, with all its dishes, or if any of
 * its dishes do, with only those. A dish on a menu counts as being for that menu's kind of meal
 * and time of year. Recipes come in order of name, except the list of them all, which is newest
 * first; a menu keeps its own order.
 */
export function browse(library: Library, filter: Filter = {}): Listing {
  const { recipes, menus } = library;
  const matching = (list: Recipe[], order: (a: Recipe, b: Recipe) => number = byName) =>
    list
      .filter(
        (recipe) =>
          isIn([recipe], filter) &&
          hasText(textsOf(recipe, recipes), filter) &&
          isSuited(recipe, recipes, filter) &&
          isAsCooked(recipe, filter),
      )
      .sort(order);
  const { parts, dishes, looseDishes } = sortRecipes(library);
  return {
    recipes: matching(Object.values(recipes), byNewest),
    menus: Object.values(menus)
      .sort(byName)
      .flatMap((menu) => listMenu(menu, recipes, filter) ?? []),
    looseDishes: matching(looseDishes),
    dishes: matching(dishes),
    parts: matching(parts),
  };
}
