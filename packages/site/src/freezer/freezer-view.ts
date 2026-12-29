/** What the Freezer screen shows. */
import {
  FREEZER_KINDS,
  mentions,
  recipesUsing,
  useFirst,
  type Kept,
  type StoredFrozenThing,
} from '@cooking-assistant/core';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { recipeLinks } from '../catalogue/stored-now.ts';
import type { LinkRowProps } from '../components/rows.tsx';
import type { Flag } from '../components/status-flag.tsx';
import { recipesShown } from '../config/freezer.json';
import { formatIngredient } from '../format/quantity.ts';
import { count } from '../format/words.ts';
import { amountText } from './amounts.ts';
import { GROUPS, keepingFlags, whenText, whyText } from './frozen-text.ts';
import { ideasLink } from './ideas-for.ts';
import { keptFlags, keptRows } from './kept-text.ts';
import { placesFor } from './places.ts';

export type Order = 'use-first' | 'by-place';

export interface FrozenRow {
  id: string;
  name: string;
  amount: string;
  detail: string;
  flags: Flag[];
}

export interface FrozenDetails extends FrozenRow {
  thing: StoredFrozenThing;
  why: string;
  /** The meals still to come that are keeping it. */
  keptFor: LinkRowProps[];
  /** The most there can be of something counted, once some is used. */
  mostLeft: number;
  /** The places it could move to. */
  places: string[];
  recipes: LinkRowProps[];
  /** Said where there are no recipes to show, or nothing at all. */
  cooking: string | null;
  /** Where to get ideas for it. Null for a meal, and for something nobody can name. */
  ideas: string | null;
}

export interface FreezerView {
  counts: string;
  isEmpty: boolean;
  /** Said when the search finds nothing. */
  noMatch: string | null;
  groups: { title: string; hint: string; rows: FrozenRow[] }[];
  open: FrozenDetails | null;
}

export interface Looking {
  today: string;
  order: Order;
  text: string;
  /** What was opened, if anything has been. */
  openId: string | undefined;
  /** Where there is room beside the list, something is always open. */
  alwaysOpen: boolean;
}

type KeptThing = Kept<StoredFrozenThing>;

const toRow = ({ thing, keeping }: KeptThing, { today, order }: Looking): FrozenRow => ({
  id: thing.id,
  name: thing.name,
  amount: amountText(thing.amount),
  detail: [order === 'by-place' ? '' : thing.place, whenText(thing, today)]
    .filter(Boolean)
    .join(' · '),
  flags: [...keepingFlags(thing, keeping, today), ...keptFlags(thing, today)],
});

function toGroups(kept: readonly KeptThing[], looking: Looking): FreezerView['groups'] {
  const group = (title: string, hint: string, isIn: (one: KeptThing) => boolean) => {
    const rows = kept.filter(isIn).map((one) => toRow(one, looking));
    return { title: `${title} · ${rows.length}`, hint, rows };
  };
  const all =
    looking.order === 'by-place'
      ? [...new Set(kept.map(({ thing }) => thing.place))]
          .sort((one, other) => one.localeCompare(other))
          .map((place) => group(place, '', ({ thing }) => thing.place === place))
      : GROUPS.map(({ state, title, hint }) =>
          group(title, hint, ({ keeping }) => keeping.state === state),
        );
  return all.filter(({ rows }) => rows.length > 0);
}

function cookingText({ name, unsure, kind }: StoredFrozenThing): string {
  if (unsure) return 'Once you know what it is, the app can look for recipes that use it.';
  if (kind !== null && FREEZER_KINDS[kind]?.isMeal) return 'This is a meal already.';
  return `None of your recipes use ${name.toLowerCase()} yet.`;
}

function toDetails(
  { thing, keeping }: KeptThing,
  { looking, catalogue, places }: { looking: Looking; catalogue: Catalogue; places: string[] },
): FrozenDetails {
  const linkTo = recipeLinks(catalogue);
  const recipes = recipesUsing(thing, catalogue.recipes)
    .slice(0, recipesShown)
    .map(({ recipe, ingredient }): LinkRowProps => ({
      href: linkTo(recipe.id),
      title: recipe.name,
      // In the recipe's own words, because it may want another kind, such as gluten-free.
      detail: `Needs ${formatIngredient(ingredient)}`,
    }));
  return {
    ...toRow({ thing, keeping }, { ...looking, order: 'use-first' }),
    thing,
    mostLeft: (thing.amount?.quantity ?? 1) - 1,
    why: whyText(thing, keeping, looking.today),
    places: places.filter((place) => place !== thing.place),
    keptFor: keptRows(thing, looking.today),
    recipes,
    cooking: recipes.length > 0 ? null : cookingText(thing),
    ideas: ideasLink(thing),
  };
}

export function toFreezerView(
  things: readonly StoredFrozenThing[],
  catalogue: Catalogue,
  looking: Looking,
): FreezerView {
  const places = placesFor(things);
  const text = looking.text.trim();
  const kept = useFirst(things, looking.today).filter(
    ({ thing }) => text === '' || mentions([thing.name, thing.place], text),
  );
  const asked = kept.find(({ thing }) => thing.id === looking.openId);
  const open = asked ?? (looking.alwaysOpen ? kept[0] : undefined);
  const used = new Set(things.map(({ place }) => place)).size;
  return {
    counts: `${count(things.length, 'thing')} · ${count(used, 'place')}`,
    isEmpty: things.length === 0,
    noMatch: things.length > 0 && kept.length === 0 ? `Nothing here matches “${text}”.` : null,
    groups: toGroups(kept, looking),
    open: open ? toDetails(open, { looking, catalogue, places }) : null,
  };
}
