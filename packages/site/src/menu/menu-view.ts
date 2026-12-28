/** What the menu screen says about the menu and its dishes, whatever has been chosen so far. */
import type { Menu, Recipe, RecipeMap } from '@cooking-assistant/core';
import { count, inWords } from '../format/words.ts';
import { recipePath } from '../routes.ts';
import { dishesChosen, type MealDraft } from './meal-draft.ts';

export interface DishRow {
  id: string;
  name: string;
  detail: string;
  href: string;
  included: boolean;
}

export interface CourseView {
  id: string;
  name: string;
  serveAt: string;
  dishes: DishRow[];
}

export interface MenuView {
  title: string;
  label: string;
  summary: string | undefined;
  chosen: string;
  /** Nothing can be planned with no dishes. */
  canPlan: boolean;
  courses: CourseView[];
}

const detailOf = ({ serves, parts = [] }: Recipe): string =>
  [`Serves ${serves} as written`, parts.length > 0 && `made of ${count(parts.length, 'part')}`]
    .filter(Boolean)
    .join(', ');

export function toMenuView(menu: Menu, draft: MealDraft, recipes: RecipeMap): MenuView {
  const total = menu.courses.flatMap(({ dishes }) => dishes).length;
  const chosen = dishesChosen(menu, draft);
  const season = inWords(menu.timeOfYear ?? []);
  return {
    title: menu.name,
    label: ['Menu', count(menu.courses.length, 'course'), season].filter(Boolean).join(' · '),
    summary: menu.summary,
    chosen: `${chosen} of ${count(total, 'dish', 'dishes')} chosen`,
    canPlan: chosen > 0,
    courses: menu.courses.map(({ id, name, dishes }) => ({
      id,
      name,
      serveAt: draft.serveAt[id] ?? '',
      dishes: dishes.map((dish) => {
        const recipe = recipes[dish];
        return {
          id: dish,
          name: recipe?.name ?? dish,
          detail: recipe ? detailOf(recipe) : 'This recipe is missing.',
          href: recipePath(dish),
          included: !draft.leftOut.includes(dish),
        };
      }),
    })),
  };
}
