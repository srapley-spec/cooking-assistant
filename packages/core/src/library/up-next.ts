import type { Face } from '../people/faces.ts';
import type { Categories, Menu, Plan, Recipe, Target } from '../types.ts';
import { sortRecipes, type Library } from './library.ts';

export type Idea = { kind: 'menu'; menu: Menu } | { kind: 'recipe'; recipe: Recipe };

export interface Heart {
  by: string;
  target: Target;
}

/** Somebody with a heart of their own to give. */
export interface HeartPerson {
  id: string;
  name: string;
  /** Their picture, once one is chosen. */
  face?: Face;
}

export interface HeartList {
  /** Whoever signs in first, then the others who were given a heart. */
  people: HeartPerson[];
  hearts: Heart[];
}

export interface UpNextInput {
  plans: readonly Plan[];
  library: Library;
  categories: Categories;
  /** A calendar date. */
  today: string;
  hearts: readonly Heart[];
}

export interface UpNext {
  /** Soonest first. None is in the past. */
  planned: Plan[];
  /** For the time of year, favourites first. */
  ideas: Idea[];
}

type Season = Categories['timeOfYear'][number];

/** Whether a day falls in a season, which may run over new year. One with no dates never does. */
function isNow({ from, to }: Season, day: string): boolean {
  if (from === undefined || to === undefined) return false;
  return from <= to ? from <= day && day <= to : from <= day || day <= to;
}

const firstServed = ({ courses }: Plan) =>
  Math.min(...courses.map(({ serveAt }) => Date.parse(serveAt)));

function ideasFor({ library, categories, today, hearts }: UpNextInput): Idea[] {
  const day = today.slice('YYYY-'.length);
  const now = categories.timeOfYear.filter((season) => isNow(season, day)).map(({ name }) => name);
  const isInSeason = ({ timeOfYear = [] }: Menu | Recipe) =>
    timeOfYear.some((name) => now.includes(name));

  const menus = Object.values(library.menus).filter(isInSeason);
  const onThem = new Set(menus.flatMap(({ courses }) => courses.flatMap(({ dishes }) => dishes)));
  const dishes = sortRecipes(library).dishes.filter(
    (recipe) => isInSeason(recipe) && !onThem.has(recipe.id),
  );

  const heartsFor = (level: Target['level'], id: string) =>
    new Set(
      hearts.filter(({ target }) => target.level === level && target.id === id).map(({ by }) => by),
    ).size;
  return [
    ...menus.map((menu) => ({
      idea: { kind: 'menu' as const, menu },
      name: menu.name,
      liked: heartsFor('menu', menu.id),
    })),
    ...dishes.map((recipe) => ({
      idea: { kind: 'recipe' as const, recipe },
      name: recipe.name,
      liked: heartsFor('recipe', recipe.id),
    })),
  ]
    .sort((a, b) => b.liked - a.liked || a.name.localeCompare(b.name))
    .map(({ idea }) => idea);
}

/** What Home suggests: meals already planned, then ideas for now. */
export const upNext = (input: UpNextInput): UpNext => ({
  planned: input.plans
    .filter(({ date }) => date >= input.today)
    .sort((a, b) => a.date.localeCompare(b.date) || firstServed(a) - firstServed(b)),
  ideas: ideasFor(input),
});
