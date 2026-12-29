/** What the Recipes screen is showing, kept in the address so that a link or Back returns to it. */
import type { Filter } from '@cooking-assistant/core';
import { ROUTES, withQuery } from '../routes.ts';

export const VIEWS = ['menus', 'dishes', 'parts'] as const;
export type View = (typeof VIEWS)[number];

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
    view: isView(view) ? view : 'menus',
    text: asked.get('text') ?? undefined,
    typeOfMeal: asked.get('meal') ?? undefined,
    timeOfYear: asked.get('season') ?? undefined,
    open: asked.get('open') ?? undefined,
  };
}

export const recipesPath = ({ view, text, typeOfMeal, timeOfYear, open }: Partial<Filters>) =>
  withQuery(ROUTES.recipes, {
    view: view === 'menus' ? undefined : view,
    text,
    meal: typeOfMeal,
    season: timeOfYear,
    open,
  });

export const isFiltering = ({ text, typeOfMeal, timeOfYear }: Filter): boolean =>
  Boolean(text?.trim() ?? '') || Boolean(typeOfMeal) || Boolean(timeOfYear);
