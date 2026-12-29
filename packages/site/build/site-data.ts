/** The one file of data the screens read, from the data repository or from invented examples. */
import type { Categories, Menu, Recipe } from '@cooking-assistant/core';
import type { Catalogue } from '../src/catalogue/catalogue.ts';
import { readDataFolder } from './data-folder.ts';

/** Until a person has edited the two lists, they hold whatever the recipes and menus use. */
function listsInUse(items: (Recipe | Menu)[]): Categories {
  const used = (key: 'typeOfMeal' | 'timeOfYear') => [
    ...new Set(items.flatMap((item) => item[key] ?? [])),
  ];
  return {
    v: 1,
    typeOfMeal: used('typeOfMeal'),
    timeOfYear: used('timeOfYear').map((name) => ({ name })),
  };
}

export function readSiteData(folder: string): Catalogue {
  const { recipes, menus, cooks, categories } = readDataFolder(folder);
  return {
    v: 1,
    recipes,
    menus: Object.fromEntries(menus.map((menu) => [menu.id, menu])),
    cooks: cooks.toSorted((a, b) => b.date.localeCompare(a.date)),
    categories: categories ?? listsInUse([...Object.values(recipes), ...menus]),
  };
}
