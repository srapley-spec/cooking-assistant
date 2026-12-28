import { lookup } from '../lookup.ts';
import type { Course, Menu, Recipe, RecipeMap } from '../types.ts';
import { sortRecipes, type Library } from './library.ts';
import { mentions } from './text.ts';

export interface Filter {
  text?: string | undefined;
  typeOfMeal?: string | undefined;
  timeOfYear?: string | undefined;
}

export interface ListedMenu {
  menu: Menu;
  courses: { course: Course; dishes: Recipe[] }[];
}

export interface Listing {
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

/** A recipe's name and ingredients, and those of its parts. */
function textsOf(recipe: Recipe, recipes: RecipeMap, seen: readonly string[] = []): string[] {
  const parts = (recipe.parts ?? [])
    .filter(({ recipe: id }) => !seen.includes(id))
    .flatMap(({ recipe: id }) => lookup(recipes, id) ?? []);
  return [
    recipe.name,
    ...recipe.ingredients.map(({ item }) => item),
    ...parts.flatMap((part) => textsOf(part, recipes, [...seen, recipe.id])),
  ];
}

const isIn = (tagged: readonly Tagged[], filter: Filter) =>
  FIELDS.every((field) => {
    const wanted = filter[field];
    return !wanted || tagged.some((item) => item[field]?.includes(wanted));
  });

const hasText = (texts: readonly string[], { text }: Filter) =>
  !text?.trim() || mentions(texts, text.trim());

function listMenu(menu: Menu, recipes: RecipeMap, filter: Filter): ListedMenu | undefined {
  const isMatch = isIn([menu], filter) && hasText([menu.name], filter);
  const courses = menu.courses.map((course) => ({
    course,
    dishes: course.dishes
      .flatMap((id) => lookup(recipes, id) ?? [])
      .filter(
        (dish) =>
          isMatch || (isIn([menu, dish], filter) && hasText(textsOf(dish, recipes), filter)),
      ),
  }));
  if (isMatch) return { menu, courses };
  const found = courses.filter(({ dishes }) => dishes.length > 0);
  return found.length > 0 ? { menu, courses: found } : undefined;
}

/**
 * What the Recipes screen lists. A menu is kept if it matches, with all its dishes, or if any of
 * its dishes do, with only those. A dish on a menu counts as being for that menu's kind of meal
 * and time of year. Recipes come in order of name; a menu keeps its own order.
 */
export function browse(library: Library, filter: Filter = {}): Listing {
  const { recipes, menus } = library;
  const matching = (list: Recipe[]) =>
    list
      .filter((recipe) => isIn([recipe], filter) && hasText(textsOf(recipe, recipes), filter))
      .sort(byName);
  const { parts, dishes, looseDishes } = sortRecipes(library);
  return {
    menus: Object.values(menus)
      .sort(byName)
      .flatMap((menu) => listMenu(menu, recipes, filter) ?? []),
    looseDishes: matching(looseDishes),
    dishes: matching(dishes),
    parts: matching(parts),
  };
}
