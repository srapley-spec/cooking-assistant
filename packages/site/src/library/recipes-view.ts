/** What the Recipes screen shows for a set of filters. */
import { browse, usedIn, type ListedMenu, type Recipe } from '@cooking-assistant/core';
import type { Catalogue } from '../catalogue/catalogue.ts';
import type { Option } from '../components/choices.tsx';
import type { MenuCardProps } from '../components/menu-card.tsx';
import type { LinkRowProps } from '../components/rows.tsx';
import { count, inWords } from '../format/words.ts';
import { toRecipeView, type RecipeViewModel } from '../recipe/recipe-view-model.ts';
import { recipePath } from '../routes.ts';
import { isFiltering, type Filters } from './filters.ts';
import { countsText, dishes, menuPath, tagsText } from './library-text.ts';

/** What the list can do besides show: open a recipe beside it, and fold a course away. */
export interface ListActions {
  /** Absent where a recipe has a page to itself. */
  openRecipe: ((id: string) => void) | undefined;
  /** Courses the person has opened or closed, by menu and course. */
  folds: Readonly<Record<string, boolean>>;
  fold: (course: string, open: boolean) => void;
}

export interface RecipesView {
  counts: string;
  mealOptions: Option[];
  seasonOptions: Option[];
  menus: MenuCardProps[];
  lists: { title: string; rows: LinkRowProps[] }[];
  isEmpty: boolean;
  /** The recipe beside the list. */
  open: RecipeViewModel | null;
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
  return (recipe: Recipe): LinkRowProps => ({
    href: recipePath(recipe.id),
    title: recipe.name,
    detail: [
      tagsText(recipe),
      recipe.parts?.length ? count(recipe.parts.length, 'part') : '',
      saysWhatItIsIn ? usedText(recipe) : '',
    ]
      .filter(Boolean)
      .join(' · '),
    current: recipe.id === openId,
    onOpen: openRecipe && (() => openRecipe(recipe.id)),
  });
}

export function toRecipesView(
  catalogue: Catalogue,
  filters: Filters,
  { openRecipe, folds, fold }: ListActions,
): RecipesView {
  const { recipes, categories } = catalogue;
  const found = browse(catalogue, filters);
  const byMenu = filters.view === 'menus';
  const isEverything = filters.view === 'recipes';
  const listed = {
    recipes: { title: 'All recipes, newest first', recipes: found.recipes },
    menus: { title: 'Dishes not in any menu', recipes: found.looseDishes },
    dishes: { title: 'All dishes', recipes: found.dishes },
    parts: { title: 'All parts', recipes: found.parts },
  }[filters.view];

  const inOrder = [...(byMenu ? found.menus.flatMap(recipesOn) : []), ...listed.recipes];
  const wanted = filters.open === undefined ? undefined : recipes[filters.open];
  const open = openRecipe && (wanted ?? inOrder[0]);

  const toRow = rowsFor(catalogue, {
    openId: open?.id,
    openRecipe,
    saysWhatItIsIn: isEverything || filters.view === 'parts',
  });

  /** A few menus are shown in full. With many, or none being looked for, courses start folded. */
  const startOpen = isFiltering(filters) || found.menus.length === 1;
  const toMenuCard = ({ menu, courses }: ListedMenu): MenuCardProps => ({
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

  const toMenuRow = ({ menu }: ListedMenu): LinkRowProps => ({
    href: menuPath(menu.id),
    title: menu.name,
    detail: [count(menu.courses.length, 'course'), tagsText(menu)].filter(Boolean).join(' · '),
  });

  const menus = byMenu ? found.menus.map(toMenuCard) : [];
  /** Among all recipes, a menu is offered only when it is what somebody looked for. */
  const menusFound =
    isEverything && isFiltering(filters) ? found.menus.filter(({ isMatch }) => isMatch) : [];
  return {
    counts: countsText(catalogue),
    mealOptions: withAll(categories.typeOfMeal),
    seasonOptions: withAll(categories.timeOfYear.map(({ name }) => name)),
    menus,
    lists: [
      { title: 'Menus', rows: menusFound.map(toMenuRow) },
      { title: listed.title, rows: listed.recipes.map(toRow) },
    ],
    isEmpty: menus.length === 0 && menusFound.length === 0 && listed.recipes.length === 0,
    open: open ? toRecipeView(open, recipes) : null,
  };
}
