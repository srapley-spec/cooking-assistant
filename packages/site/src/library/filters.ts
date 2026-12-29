/** What the Recipes screen is showing, kept in the address so that a link or Back returns to it. */
import type { Filter } from '@cooking-assistant/core';
import { readAllergenFilter, writeAllergenFilter } from '../recipe/allergen-view.ts';
import { ROUTES, withQuery } from '../routes.ts';

export const VIEWS = ['recipes', 'menus', 'dishes', 'parts'] as const;
export type View = (typeof VIEWS)[number];

/** What Recipes opens on, and what an address that names no view means. */
export const FIRST_VIEW: View = 'recipes';

export interface Filters extends Filter {
  view: View;
  /** The recipe open beside the list. */
  open?: string | undefined;
}

const isView = (value: string | null): value is View => VIEWS.some((view) => view === value);

export function readFilters(query: string): Filters {
  const asked = new URLSearchParams(query);
  const view = asked.get('view');
  return {
    view: isView(view) ? view : FIRST_VIEW,
    text: asked.get('text') ?? undefined,
    typeOfMeal: asked.get('meal') ?? undefined,
    timeOfYear: asked.get('season') ?? undefined,
    allergen: readAllergenFilter(asked.get('allergens')),
    open: asked.get('open') ?? undefined,
  };
}

export const recipesPath = ({
  view,
  text,
  typeOfMeal,
  timeOfYear,
  allergen,
  open,
}: Partial<Filters>) =>
  withQuery(ROUTES.recipes, {
    view: view === FIRST_VIEW ? undefined : view,
    text,
    meal: typeOfMeal,
    season: timeOfYear,
    allergens: writeAllergenFilter(allergen),
    open,
  });

export const isFiltering = ({ text, typeOfMeal, timeOfYear, allergen }: Filter): boolean =>
  Boolean(text?.trim() ?? '') || Boolean(typeOfMeal) || Boolean(timeOfYear) || Boolean(allergen);
