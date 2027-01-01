/** How recipes, menus and cooks are described in lists, wherever the list is. */
import {
  browse,
  type CookRecord,
  type Library,
  type Menu,
  type Plan,
  type Recipe,
  type SavedCook,
} from '@cooking-assistant/core';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { recipeLinks } from '../catalogue/stored-now.ts';
import type { TileProps } from '../components/shelf.tsx';
import { formatClock, formatDay } from '../format/time.ts';
import { count, inWords } from '../format/words.ts';
import { cookedPath, ROUTES, withQuery } from '../routes.ts';
import { cookedHere } from './cooked-here.ts';
import { lookOf } from './dish-look.ts';

type Tagged = Pick<Menu, 'typeOfMeal' | 'timeOfYear'>;

export const menuPath = (id: string): string => withQuery(ROUTES.menu, { id });

/** Where a menu is changed. Without one, where a new one is made. */
export const editMenuPath = (id?: string): string => withQuery(ROUTES.editMenu, { id });

export const tagsText = ({ typeOfMeal = [], timeOfYear = [] }: Tagged): string =>
  [typeOfMeal.join(', '), timeOfYear.join(', ')].filter(Boolean).join(' · ');

/** Said under what a search found: that there is nothing, or more than is shown. */
export function foundNote(found: number, shown: number): string | null {
  if (found === 0) return 'Nothing matches.';
  return found > shown ? `${found - shown} more. Type more of the name to find them.` : null;
}

export const dishes = (n: number): string => count(n, 'dish', 'dishes');

/** Midday, because midnight on its own can be the day before somewhere else. */
export const formatDate = (date: string): string => formatDay(`${date}T12:00`);

export function countsText(library: Library): string {
  const all = browse(library);
  return [
    count(all.menus.length, 'menu'),
    dishes(all.dishes.length),
    count(all.parts.length, 'part'),
  ].join(', ');
}

export const recipeTile = (catalogue: Catalogue, recipe: Recipe): TileProps => ({
  href: recipeLinks(catalogue)(recipe.id),
  kind: 'Recipe',
  title: recipe.name,
  look: lookOf(catalogue, recipe),
  cooked: cookedHere(catalogue, recipe),
  detail: tagsText(recipe) || (recipe.summary ?? ''),
});

export const menuTile = (menu: Menu): TileProps => ({
  href: menuPath(menu.id),
  kind: `Menu · ${count(menu.courses.length, 'course')}`,
  title: menu.name,
  detail: tagsText(menu) || (menu.summary ?? ''),
});

/** What to call a meal: its own name, its menu's, or what is in it. */
export function mealName(
  { name, menu }: Pick<Plan, 'name' | 'menu'>,
  dishIds: string[],
  { recipes, menus }: Library,
): string {
  const onMenu = menu === undefined ? undefined : menus[menu]?.name;
  const inIt = dishIds.flatMap((id) => recipes[id]?.name ?? []);
  return name ?? onMenu ?? (inIt.length > 0 ? inWords(inIt) : 'A meal');
}

export function cookTile(cook: CookRecord, library: Library): TileProps {
  const served = cook.courses.find(({ servedAt }) => servedAt)?.servedAt;
  const people = count(cook.headCount, 'person', 'people');
  return {
    href: cookedPath(cook.id),
    kind: formatDate(cook.date),
    title: mealName(cook, [], library),
    detail: served ? `Served at ${formatClock(served)} to ${people}` : `For ${people}`,
  };
}

/** A meal the household cooked and kept, which has no public record to say more. */
export const savedCookTile = ({ id, name, date }: SavedCook): TileProps => ({
  href: cookedPath(id),
  kind: formatDate(date),
  title: name ?? 'A meal',
  detail: 'Saved',
});
