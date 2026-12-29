/** What the Recipes screen is showing, kept in the address so that a link or Back returns to it. */
import type { Filter } from '@cooking-assistant/core';
import { readAllergenFilter, writeAllergenFilter } from '../recipe/allergen-view.ts';
import { ROUTES, withQuery } from '../routes.ts';

export const VIEWS = ['recipes', 'menus', 'dishes', 'parts'] as const;
export type View = (typeof VIEWS)[number];

/** What Recipes opens on, and what an address that names no view means. */
export const FIRST_VIEW: View = 'recipes';

/** A list to pick from, or the cards themselves to go through one at a time. */
export const LAYOUTS = ['list', 'cards'] as const;
export type Layout = (typeof LAYOUTS)[number];

/** What an address that names no layout means, on a device that has never chosen one. */
export const FIRST_LAYOUT: Layout = 'list';

export interface Filters extends Filter {
  view: View;
  /** Absent while the address does not say, so that what this device chose last can decide. */
  layout?: Layout | undefined;
  /** The recipe open beside the list, or the card being looked at. */
  open?: string | undefined;
}

/** How the address says it. Everything is shown when it says nothing. */
const COOKED: Readonly<Record<string, boolean>> = { yes: true, no: false };

const isOneOf =
  <Name extends string>(names: readonly Name[]) =>
  (value: unknown): value is Name =>
    names.some((name) => name === value);
const isView = isOneOf(VIEWS);
const isLayout = isOneOf(LAYOUTS);

/** What the address says comes first, then what this device chose last, however that was kept. */
export const layoutShown = (asked: Layout | undefined, last: unknown): Layout =>
  asked ?? (isLayout(last) ? last : FIRST_LAYOUT);

/**
 * As cards, choosing something else to look through starts at its first card: the card that was
 * being looked at may not be among them. A list keeps what is open beside it.
 */
export function startAgain({ layout }: Filters, over: Partial<Filters>): Partial<Filters> {
  const moves = 'open' in over || 'layout' in over;
  return layout === 'cards' && !moves ? { open: undefined } : {};
}

export function readFilters(query: string): Filters {
  const asked = new URLSearchParams(query);
  const view = asked.get('view');
  const layout = asked.get('as');
  return {
    view: isView(view) ? view : FIRST_VIEW,
    layout: isLayout(layout) ? layout : undefined,
    text: asked.get('text') ?? undefined,
    typeOfMeal: asked.get('meal') ?? undefined,
    timeOfYear: asked.get('season') ?? undefined,
    allergen: readAllergenFilter(asked.get('allergens')),
    cooked: COOKED[asked.get('cooked') ?? ''],
    open: asked.get('open') ?? undefined,
  };
}

/** A layout is named only by a link that asks for one. What is chosen is kept by the device. */
export const recipesPath = ({
  view,
  layout,
  text,
  typeOfMeal,
  timeOfYear,
  allergen,
  cooked,
  open,
}: Partial<Filters>) =>
  withQuery(ROUTES.recipes, {
    view: view === FIRST_VIEW ? undefined : view,
    as: layout,
    text,
    meal: typeOfMeal,
    season: timeOfYear,
    allergens: writeAllergenFilter(allergen),
    cooked: cooked === undefined ? undefined : cooked ? 'yes' : 'no',
    open,
  });

export const isFiltering = ({ text, typeOfMeal, timeOfYear, allergen }: Filter): boolean =>
  Boolean(text?.trim() ?? '') || Boolean(typeOfMeal) || Boolean(timeOfYear) || Boolean(allergen);

/** Whether one of the choices kept behind "More ways to choose" has been made. */
export const isRarerChosen = ({ view, timeOfYear, allergen }: Filters): boolean =>
  view !== FIRST_VIEW || Boolean(timeOfYear) || Boolean(allergen);
