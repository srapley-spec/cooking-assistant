/** What a meal is chosen from: a menu, or dishes that are on none. */
import type { Library, Menu, Plan, Recipe } from '@cooking-assistant/core';
import { nameOf } from '../meal/name-of.ts';

/** A menu has an id to go back to. A dish cooked on its own has none. */
export type MealSource = Pick<Menu, 'name' | 'courses' | 'summary' | 'timeOfYear'> & {
  id?: string;
};

const ONLY_COURSE = { id: 'main', name: 'Main' };

export const dishAlone = ({ id, name }: Recipe): MealSource => ({
  name,
  courses: [{ ...ONLY_COURSE, dishes: [id] }],
});

/** What a saved meal was chosen from. Without its menu that is the dishes it has. */
export function sourceOf(plan: Plan, library: Library): MealSource {
  const menu = plan.menu === undefined ? undefined : library.menus[plan.menu];
  if (menu) return menu;
  const courses = plan.courses.map(({ id, name, dishes }) => ({ id, name, dishes }));
  return { name: nameOf(plan, library), courses };
}

/** The one dish, when that is all there is to choose. */
export function onlyDish({ id, courses }: MealSource): string | undefined {
  const [dish, another] = courses.flatMap(({ dishes }) => dishes);
  return id === undefined && another === undefined ? dish : undefined;
}
