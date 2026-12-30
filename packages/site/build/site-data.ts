/** The one file of data the screens read, from the data repository or from invented examples. */
import { listsInUse } from '@cooking-assistant/core';
import type { Catalogue } from '../src/catalogue/catalogue.ts';
import { foundIn } from './found-pictures.ts';
import { readDataFolder } from './data-folder.ts';

export function readSiteData(folder: string): Catalogue {
  const { recipes, menus, cooks, categories, pictures } = readDataFolder(folder);
  return {
    v: 1,
    recipes,
    menus: Object.fromEntries(menus.map((menu) => [menu.id, menu])),
    cooks: cooks.toSorted((a, b) => b.date.localeCompare(a.date)),
    categories: categories ?? listsInUse([...Object.values(recipes), ...menus]),
    found: foundIn(folder, pictures),
  };
}
