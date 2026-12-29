/** What the menu screen says about the menu and its dishes, whatever has been chosen so far. */
import type { Recipe, RecipeMap } from '@cooking-assistant/core';
import { count, inWords } from '../format/words.ts';
import { addDays, formatDay, zonedTime } from '../format/time.ts';
import { dishesChosen, type MealDraft } from './meal-draft.ts';
import { onlyDish, type MealSource } from './meal-source.ts';

export interface DishRow {
  id: string;
  name: string;
  detail: string;
  included: boolean;
}

export interface CourseView {
  id: string;
  name: string;
  serveAt: string;
  /** The day it is eaten, when that is after midnight and so not the meal's own. */
  day: string | null;
  dishes: DishRow[];
}

export interface MenuView {
  title: string;
  label: string;
  summary: string | undefined;
  chosen: string;
  courses: CourseView[];
}

const detailOf = ({ serves, parts = [] }: Recipe): string =>
  [`Serves ${serves} as written`, parts.length > 0 && `made of ${count(parts.length, 'part')}`]
    .filter(Boolean)
    .join(', ');

function laterDay({ date, daysLater, serveAt }: MealDraft, course: string): string | null {
  const days = daysLater[course] ?? 0;
  if (days === 0 || date === '' || !serveAt[course]) return null;
  return formatDay(zonedTime(addDays(date, days), serveAt[course]));
}

const kindOf = (menu: MealSource): string[] =>
  onlyDish(menu) === undefined ? ['Menu', count(menu.courses.length, 'course')] : ['One dish'];

export function toMenuView(menu: MealSource, draft: MealDraft, recipes: RecipeMap): MenuView {
  const total = menu.courses.flatMap(({ dishes }) => dishes).length;
  const chosen = dishesChosen(menu, draft);
  const season = inWords(menu.timeOfYear ?? []);
  return {
    title: menu.name,
    label: [...kindOf(menu), season].filter(Boolean).join(' · '),
    summary: menu.summary,
    chosen: `${chosen} of ${count(total, 'dish', 'dishes')} chosen`,
    courses: menu.courses.map(({ id, name, dishes }) => ({
      id,
      name,
      serveAt: draft.serveAt[id] ?? '',
      day: laterDay(draft, id),
      dishes: dishes.map((dish) => {
        const recipe = recipes[dish];
        return {
          id: dish,
          name: recipe?.name ?? dish,
          detail: recipe ? detailOf(recipe) : 'This recipe is missing.',
          included: !draft.leftOut.includes(dish),
        };
      }),
    })),
  };
}
