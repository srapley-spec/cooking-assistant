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
import { cookedText } from '../components/cooked-mark.tsx';
import type { MenuCardProps } from '../components/menu-card.tsx';
import type { LinkRowProps } from '../components/rows.tsx';
import { count, inWords } from '../format/words.ts';
import { toRecipeView, type RecipeViewModel } from '../recipe/recipe-view-model.ts';
import {
  ALLERGEN_OPTIONS,
  canBeMadeIn,
  knownAllergens,
  uncheckedText,
  unsaidText,
} from '../recipe/allergen-view.ts';
import { isUnbuilt, recipeLinks } from '../catalogue/stored-now.ts';
import { cardsOf, type CardsView } from './cards-view.ts';
import { chosenIn, type Chosen } from './chosen.ts';
import { cookedHere } from './cooked-here.ts';
import { lookOf } from './dish-look.ts';
import { isFiltering, type Filters, type View } from './filters.ts';
import { dishes, menuPath, tagsText } from './library-text.ts';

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
  /**
   * How many recipes each part of the switch would show, with the other choices as they are. Null
   * where nobody is signed in to be told which are cooked.
   */
  cookedCounts: { all: number; cooked: number; notYet: number } | null;
  mealOptions: Option[];
  seasonOptions: Option[];
  /** What is chosen behind the Filter button, so that nothing narrows the list from out of sight. */
  chosen: Chosen[];
  allergenOptions: Option[];
  /** What an allergen filter leaves out, so that a short list is not taken for all there is. */
  leftOut: string | undefined;
  /** What it means that a row says nothing of an allergen. Cards say it themselves. */
  unsaid: string | undefined;
  menus: MenuCardProps[];
  lists: { title: string; rows: LinkRowProps[] }[];
  isEmpty: boolean;
  /** Said when there is nothing to list. */
  empty: string;
  /** The recipe beside the list. */
  open: RecipeViewModel | null;
  /** What the list holds as cards to go through, or null while it is shown as a list. */
  cards: CardsView | null;
  /** The open recipe has the screen to itself, because it has no page of its own yet. */
  alone: boolean;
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
  return (recipe: Recipe): LinkRowProps => {
    const look = lookOf(catalogue, recipe);
    /** The tab says the type of meal it is coloured by, so the line beside it leaves that out. */
    const others = (recipe.typeOfMeal ?? []).filter((name) => name !== look.meal);
    return {
      href: linkTo(recipe.id),
      title: recipe.name,
      look,
      cooked: cookedHere(catalogue, recipe),
      detail: [
        tagsText({ ...recipe, typeOfMeal: others }),
        recipe.parts?.length ? count(recipe.parts.length, 'part') : '',
        saysWhatItIsIn ? usedText(recipe) : '',
      ]
        .filter(Boolean)
        .join(' · '),
      allergens: knownAllergens(recipe, catalogue.recipes).join(' · '),
      canBeMade: canBeMadeIn(recipe, catalogue.recipes),
      current: recipe.id === openId,
      onOpen: openRecipe && (() => openRecipe(recipe.id)),
    };
  };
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

const kindOf = ({ cooked }: Filters): string =>
  cooked === undefined ? 'All recipes' : cookedText(cooked);

function emptyText({ cooked }: Filters): string {
  if (cooked === undefined) return 'Nothing matches. Take off a filter or change the search.';
  return cooked
    ? 'Nothing here has been cooked yet. Take off a filter above.'
    : 'Nothing here is waiting to be cooked. Take off a filter above.';
}

/** What each view lists, of what was found. */
function shownIn(filters: Filters, found: Listing): Shown {
  const views: Record<View, Shown> = {
    recipes: {
      title: `${kindOf(filters)}, newest first`,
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

/** The recipes a view lists, each once, however many menus it is on. */
function recipesIn(catalogue: Catalogue, filters: Filters): number {
  const { menusInFull = [], recipes } = shownIn(filters, browse(catalogue, filters));
  return new Set([...menusInFull.flatMap(recipesOn), ...recipes].map(({ id }) => id)).size;
}

function countEach(catalogue: Catalogue, filters: Filters) {
  const howMany = (cooked: Filters['cooked']) => recipesIn(catalogue, { ...filters, cooked });
  return { all: howMany(undefined), cooked: howMany(true), notYet: howMany(false) };
}

/** Where it is not known which are cooked, an address that asks for them is taken to ask for all. */
const answerable = ({ knowsCooked }: Catalogue, asked: Filters): Filters =>
  knowsCooked ? asked : { ...asked, cooked: undefined };

/** A few menus are shown in full. With many, or none being looked for, courses start folded. */
const startsOpen = (filters: Filters, { menus }: Listing): boolean =>
  isFiltering(filters) || filters.cooked !== undefined || menus.length === 1;

const nothingIn = (...lists: (readonly unknown[] | undefined)[]): boolean =>
  lists.every((list) => !list?.length);

export function toRecipesView(
  catalogue: Catalogue,
  asked: Filters,
  { openRecipe, folds, fold, cardsBefore }: ListActions,
): RecipesView {
  const filters = answerable(catalogue, asked);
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

  const startOpen = startsOpen(filters, found);
  return {
    cookedCounts: catalogue.knowsCooked ? countEach(catalogue, filters) : null,
    mealOptions: withAll(categories.typeOfMeal),
    seasonOptions: withAll(categories.timeOfYear.map(({ name }) => name)),
    chosen: chosenIn(filters),
    allergenOptions: ALLERGEN_OPTIONS,
    leftOut: uncheckedText(filters.allergen, recipes),
    unsaid: rows.cards ? undefined : unsaidText(inOrder, recipes),
    menus: rows.menus.map(menuCardsFor({ folds, fold, startOpen, toRow })),
    lists: [
      { title: 'Menus', rows: menusByName.map(menuRow) },
      { title: shown.title, rows: rows.recipes.map(toRow) },
    ],
    cards: rows.cards,
    isEmpty: nothingIn(menusInFull, menusByName, shown.recipes, rows.cards?.slides),
    empty: emptyText(filters),
    open: open ? toRecipeView(open, recipes, recipeLinks(catalogue)) : null,
    /** As cards, the recipe the address names is one of them, never a screen to itself. */
    alone: alone && rows.cards === null,
  };
}
