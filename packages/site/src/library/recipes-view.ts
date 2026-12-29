/** What the Recipes screen shows for a set of filters. */
import {
  browse,
  usedIn,
  type ListedMenu,
  type Listing,
  type Recipe,
} from '@cooking-assistant/core';
import type { Catalogue } from '../catalogue/catalogue.ts';
import type { Option } from '../components/choices.tsx';
import type { MenuCardProps } from '../components/menu-card.tsx';
import type { LinkRowProps } from '../components/rows.tsx';
import settings from '../config/recipes.json';
import { untestedFlag } from '../format/certainty.ts';
import { count, inWords } from '../format/words.ts';
import { toRecipeView, type RecipeViewModel } from '../recipe/recipe-view-model.ts';
import { ALLERGEN_OPTIONS, allergenTags, uncheckedText } from '../recipe/allergen-view.ts';
import { isUnbuilt, recipeLinks } from '../catalogue/stored-now.ts';
import { isFiltering, isRarerChosen, type Filters, type View } from './filters.ts';
import { countsText, dishes, menuPath, tagsText } from './library-text.ts';

/** What the list can do besides show: open a recipe beside it, and fold a course away. */
export interface ListActions {
  /** Absent where a recipe has a page to itself. */
  openRecipe: ((id: string) => void) | undefined;
  /** Courses the person has opened or closed, by menu and course. */
  folds: Readonly<Record<string, boolean>>;
  fold: (course: string, open: boolean) => void;
  /**
   * The cards as they were last drawn, by id. A card being looked at stays where it was when a
   * change to it, such as filing it elsewhere, takes it out of what is being shown.
   */
  cardsBefore?: readonly string[];
}

export interface RecipesView {
  counts: string;
  mealOptions: Option[];
  seasonOptions: Option[];
  /** One of the choices kept out of the way is made, so they are shown from the start. */
  rarerChosen: boolean;
  allergenOptions: Option[];
  /** What an allergen filter leaves out, so that a short list is not taken for all there is. */
  leftOut: string | undefined;
  menus: MenuCardProps[];
  lists: { title: string; rows: LinkRowProps[] }[];
  isEmpty: boolean;
  /** The recipe beside the list. */
  open: RecipeViewModel | null;
  /** What the list holds as cards to go through, or null while it is shown as a list. */
  cards: CardsView | null;
  /** The open recipe has the screen to itself, because it has no page of its own yet. */
  alone: boolean;
}

export interface CardSlide {
  id: string;
  name: string;
  /** Worked out only for the card being looked at and those next to it. */
  recipe: RecipeViewModel | null;
}

export interface CardsView {
  slides: CardSlide[];
  /** Where the card being looked at is among them. */
  current: number;
}

/** The choice that is no choice. */
export const ALL = '';

const withAll = (names: string[]): Option[] => [
  { id: ALL, label: 'All' },
  ...names.map((name) => ({ id: name, label: name })),
];

const recipesOn = ({ courses }: ListedMenu): Recipe[] => courses.flatMap((course) => course.dishes);

interface RowLook {
  /** The recipe already open beside the list. */
  openId: string | undefined;
  openRecipe: ListActions['openRecipe'];
  /** Says which dishes a part belongs to. */
  saysWhatItIsIn: boolean;
}

function rowsFor(catalogue: Catalogue, { openId, openRecipe, saysWhatItIsIn }: RowLook) {
  const uses = usedIn(catalogue);
  const usedText = ({ id }: Recipe): string => {
    const names = uses[id]?.recipes.flatMap((dish) => catalogue.recipes[dish]?.name ?? []) ?? [];
    return names.length > 0 ? `Part of ${inWords(names)}` : '';
  };
  const linkTo = recipeLinks(catalogue);
  return (recipe: Recipe): LinkRowProps => ({
    href: linkTo(recipe.id),
    title: recipe.name,
    detail: [
      untestedFlag(recipe)?.text,
      tagsText(recipe),
      ...allergenTags(recipe, catalogue.recipes),
      recipe.parts?.length ? count(recipe.parts.length, 'part') : '',
      saysWhatItIsIn ? usedText(recipe) : '',
    ]
      .filter(Boolean)
      .join(' · '),
    current: recipe.id === openId,
    onOpen: openRecipe && (() => openRecipe(recipe.id)),
  });
}

interface Shown {
  title: string;
  recipes: Recipe[];
  /** Menus drawn in full, with their courses and dishes. */
  menusInFull?: ListedMenu[];
  /** Menus offered by name, above the recipes. */
  menusByName?: ListedMenu[];
  saysWhatItIsIn?: boolean;
}

/** What each view lists, of what was found. */
function shownIn(filters: Filters, found: Listing): Shown {
  const views: Record<View, Shown> = {
    recipes: {
      title: 'All recipes, newest first',
      recipes: found.recipes,
      /** Only when a menu is itself what somebody looked for. */
      menusByName: isFiltering(filters) ? found.menus.filter(({ isMatch }) => isMatch) : [],
      saysWhatItIsIn: true,
    },
    menus: {
      title: 'Dishes not in any menu',
      recipes: found.looseDishes,
      menusInFull: found.menus,
    },
    dishes: { title: 'All dishes', recipes: found.dishes },
    parts: { title: 'All parts', recipes: found.parts, saysWhatItIsIn: true },
  };
  return views[filters.view];
}

const menuRow = ({ menu }: ListedMenu): LinkRowProps => ({
  href: menuPath(menu.id),
  title: menu.name,
  detail: [count(menu.courses.length, 'course'), tagsText(menu)].filter(Boolean).join(' · '),
});

interface CardLook extends Pick<ListActions, 'folds' | 'fold'> {
  startOpen: boolean;
  toRow: (recipe: Recipe) => LinkRowProps;
}

const menuCardsFor =
  ({ folds, fold, startOpen, toRow }: CardLook) =>
  ({ menu, courses }: ListedMenu): MenuCardProps => ({
    label: `Menu · ${count(menu.courses.length, 'course')}`,
    name: menu.name,
    detail: tagsText(menu),
    href: menuPath(menu.id),
    courses: courses.map(({ course, dishes: onIt }) => {
      const key = `${menu.id}/${course.id}`;
      const isOpen = folds[key] ?? startOpen;
      return {
        id: course.id,
        name: course.name,
        count: dishes(onIt.length),
        open: isOpen,
        toggle: () => fold(key, !isOpen),
        dishes: onIt.map(toRow),
      };
    }),
  });

/** Every recipe the list holds, once each, as cards. A recipe on two menus is one card. */
/** The recipes found, with the one being looked at put back where it was if it is no longer among them. */
function withHeld(found: Recipe[], held: Recipe | undefined, before: readonly string[]): Recipe[] {
  const was = held ? before.indexOf(held.id) : -1;
  if (!held || was < 0 || found.includes(held)) return found;
  return [...found.slice(0, was), held, ...found.slice(was)];
}

interface CardsAsked {
  openId: string | undefined;
  before: readonly string[] | undefined;
}

function cardsOf(inOrder: Recipe[], { openId, before = [] }: CardsAsked, catalogue: Catalogue) {
  const { recipes } = catalogue;
  const links = recipeLinks(catalogue);
  const held = openId === undefined ? undefined : recipes[openId];
  const each = withHeld([...new Set(inOrder)], held, before);
  const current = Math.max(
    0,
    each.findIndex(({ id }) => id === openId),
  );
  const isNear = (at: number) => Math.abs(at - current) <= settings.cardsDrawnEachSide;
  const slides = each.map((recipe, at) => ({
    id: recipe.id,
    name: recipe.name,
    recipe: isNear(at) ? toRecipeView(recipe, recipes, links) : null,
  }));
  return { slides, current };
}

interface Rows {
  menus: ListedMenu[];
  recipes: Recipe[];
}

/** As cards, the recipes are the cards and nothing is listed but a menu that was looked for. */
const laidOut = (
  asCards: boolean,
  rows: Rows,
  cards: () => CardsView,
): Rows & Pick<RecipesView, 'cards'> =>
  asCards ? { cards: cards(), menus: [], recipes: [] } : { cards: null, ...rows };

/**
 * Where there is room, the recipe asked for or else the first listed is open beside the list. Where
 * there is not, only one with no page of its own is shown here, and it has the screen to itself.
 */
function whatIsOpen(
  catalogue: Catalogue,
  asked: string | undefined,
  fits: boolean,
  first?: Recipe,
) {
  const wanted = asked === undefined ? undefined : catalogue.recipes[asked];
  if (fits) return { open: wanted ?? first, alone: false };
  const alone = isUnbuilt(catalogue, wanted?.id);
  return { open: alone ? wanted : undefined, alone };
}

const nothingIn = (...lists: (readonly unknown[] | undefined)[]): boolean =>
  lists.every((list) => !list?.length);

export function toRecipesView(
  catalogue: Catalogue,
  filters: Filters,
  { openRecipe, folds, fold, cardsBefore }: ListActions,
): RecipesView {
  const { recipes, categories } = catalogue;
  const found = browse(catalogue, filters);
  const shown = shownIn(filters, found);
  const { menusInFull = [], menusByName = [], saysWhatItIsIn = false } = shown;

  const inOrder = [...menusInFull.flatMap(recipesOn), ...shown.recipes];
  const { open, alone } = whatIsOpen(catalogue, filters.open, openRecipe !== undefined, inOrder[0]);
  const rows = laidOut(
    filters.layout === 'cards',
    { menus: menusInFull, recipes: shown.recipes },
    () => cardsOf(inOrder, { openId: filters.open, before: cardsBefore }, catalogue),
  );
  const toRow = rowsFor(catalogue, { openId: open?.id, openRecipe, saysWhatItIsIn });

  /** A few menus are shown in full. With many, or none being looked for, courses start folded. */
  const startOpen = isFiltering(filters) || found.menus.length === 1;
  return {
    counts: countsText(catalogue),
    mealOptions: withAll(categories.typeOfMeal),
    seasonOptions: withAll(categories.timeOfYear.map(({ name }) => name)),
    rarerChosen: isRarerChosen(filters),
    allergenOptions: ALLERGEN_OPTIONS,
    leftOut: uncheckedText(filters.allergen, recipes),
    menus: rows.menus.map(menuCardsFor({ folds, fold, startOpen, toRow })),
    lists: [
      { title: 'Menus', rows: menusByName.map(menuRow) },
      { title: shown.title, rows: rows.recipes.map(toRow) },
    ],
    cards: rows.cards,
    isEmpty: nothingIn(menusInFull, menusByName, shown.recipes, rows.cards?.slides),
    open: open ? toRecipeView(open, recipes, recipeLinks(catalogue)) : null,
    /** As cards, the recipe the address names is one of them, never a screen to itself. */
    alone: alone && rows.cards === null,
  };
}
