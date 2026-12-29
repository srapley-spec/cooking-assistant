/** What could be cooked on a day: what was searched for, or else favourites and ideas for now. */
import { browse, upNext, type Heart, type Menu, type Recipe } from '@cooking-assistant/core';
import type { Catalogue } from '../catalogue/catalogue.ts';
import settings from '../config/week.json';
import { dishAlone, type MealSource } from '../menu/meal-source.ts';

export type IdeaKind = 'dish' | 'menu';

export interface MealIdea {
  id: string;
  name: string;
  source: MealSource;
}

export interface MealIdeas {
  title: string;
  ideas: MealIdea[];
  /** What else to know, such as that there are more. */
  note: string | null;
}

const ofMenu = (menu: Menu): MealIdea => ({ id: menu.id, name: menu.name, source: menu });
const ofDish = (dish: Recipe): MealIdea => ({
  id: dish.id,
  name: dish.name,
  source: dishAlone(dish),
});

const once = (ideas: MealIdea[]): MealIdea[] => [
  ...new Map(ideas.map((idea) => [idea.id, idea])).values(),
];

function matching(kind: IdeaKind, text: string, catalogue: Catalogue): MealIdea[] {
  const { menus, dishes } = browse(catalogue, { text });
  return kind === 'menu' ? menus.map(({ menu }) => ofMenu(menu)) : dishes.map(ofDish);
}

function favourites(kind: IdeaKind, hearts: readonly Heart[], catalogue: Catalogue): MealIdea[] {
  return hearts.flatMap(({ target: { level, id } }) => {
    if (kind === 'menu') {
      const menu = level === 'menu' ? catalogue.menus[id] : undefined;
      return menu ? [ofMenu(menu)] : [];
    }
    const dish = level === 'recipe' ? catalogue.recipes[id] : undefined;
    return dish ? [ofDish(dish)] : [];
  });
}

function forNow(
  kind: IdeaKind,
  { hearts, catalogue, today }: Pick<IdeasFrom, 'hearts' | 'catalogue' | 'today'>,
): MealIdea[] {
  const { categories } = catalogue;
  const { ideas } = upNext({ plans: [], library: catalogue, categories, today, hearts });
  return ideas.flatMap((idea) => {
    if (idea.kind === 'menu') return kind === 'menu' ? [ofMenu(idea.menu)] : [];
    return kind === 'dish' ? [ofDish(idea.recipe)] : [];
  });
}

export interface IdeasFrom {
  catalogue: Catalogue;
  hearts: readonly Heart[];
  /** A calendar day. */
  today: string;
}

export function mealIdeas(kind: IdeaKind, text: string, from: IdeasFrom): MealIdeas {
  const wanted = text.trim();
  if (wanted === '') {
    const suggested = once([
      ...favourites(kind, from.hearts, from.catalogue),
      ...forNow(kind, from),
    ]);
    if (suggested.length > 0) {
      const ideas = suggested.slice(0, settings.ideasShown);
      return { title: 'Favourites and ideas for now', ideas, note: null };
    }
  }
  const found = matching(kind, wanted, from.catalogue);
  const ideas = found.slice(0, settings.foundShown);
  const more = found.length - ideas.length;
  return {
    title: wanted === '' ? 'Everything' : 'Found',
    ideas,
    note:
      found.length === 0
        ? 'Nothing matches.'
        : more > 0
          ? `${more} more. Type more of the name to find them.`
          : null,
  };
}
