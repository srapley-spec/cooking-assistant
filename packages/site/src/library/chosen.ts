/** What Recipes has been narrowed to by the choices behind its Filter button, to say while they are put away. */
import { cookedText } from '../components/cooked-mark.tsx';
import type { Option } from '../components/choices.tsx';
import { ALLERGEN_OPTIONS, writeAllergenFilter } from '../recipe/allergen-view.ts';
import { FIRST_VIEW, type Filters, type View } from './filters.ts';

export const VIEW_OPTIONS: Option<View>[] = [
  { id: 'recipes', label: 'All recipes' },
  { id: 'menus', label: 'By menu' },
  { id: 'dishes', label: 'All dishes' },
  { id: 'parts', label: 'All parts' },
];

export interface Chosen {
  label: string;
  /** What to change to be without it. */
  without: Partial<Filters>;
}

const labelOf = (options: readonly Option[], id: string | undefined): string | undefined =>
  options.find((option) => option.id === id)?.label;

/** The search and the type of meal are always in view, so they are not among them. */
export function chosenIn({ view, cooked, timeOfYear, allergen }: Filters): Chosen[] {
  const each: { label: string | undefined; without: Partial<Filters> }[] = [
    {
      label: cooked === undefined ? undefined : cookedText(cooked),
      without: { cooked: undefined, open: undefined },
    },
    { label: timeOfYear, without: { timeOfYear: undefined } },
    {
      label: allergen && labelOf(ALLERGEN_OPTIONS, writeAllergenFilter(allergen)),
      without: { allergen: undefined },
    },
    {
      label: view === FIRST_VIEW ? undefined : labelOf(VIEW_OPTIONS, view),
      without: { view: FIRST_VIEW },
    },
  ];
  return each.flatMap(({ label, without }) => (label ? [{ label, without }] : []));
}
