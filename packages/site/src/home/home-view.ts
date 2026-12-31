/** What Home shows. It stays the same length however many recipes there are. */
import { upNext, type Idea, type Library, type Plan } from '@cooking-assistant/core';
import type { Household } from '../api/household.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import type { ActionCardProps } from '../components/action-card.tsx';
import type { LinkRowProps } from '../components/rows.tsx';
import type { TileProps } from '../components/shelf.tsx';
import settings from '../config/home.json';
import { dateOf } from '../format/time.ts';
import { count } from '../format/words.ts';
import { recipesPath } from '../library/filters.ts';
import { loversOf } from '../household/heart-views.ts';
import {
  cookTile,
  countsText,
  formatDate,
  mealName,
  menuTile,
  recipeTile,
} from '../library/library-text.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { toMe, type Me } from '../session/me.ts';

interface Chip {
  href: string;
  label: string;
}

/** What only a signed-in device sees. */
export interface PrivateHome {
  me: Me;
  notice: string | null;
  /** The one thing in progress. */
  carryOn: ActionCardProps | null;
  waiting: LinkRowProps[];
  planned: ActionCardProps[];
  favourites: TileProps[];
}

export interface HomeView {
  private: PrivateHome | null;
  ideas: TileProps[];
  recent: TileProps[];
  meals: Chip[];
  seasons: Chip[];
  counts: string;
}

const MS_IN_DAY = 86_400_000;

const debriefPath = (id: string) => withQuery(ROUTES.debrief, { id });
const cookingNow = (): ActionCardProps => ({
  label: 'Cooking now',
  title: 'A meal is under way',
  detail: 'Every timer, step and temperature is on the cook screen.',
  action: { text: 'Open the cook', href: ROUTES.cook },
  now: true,
});

interface Finished {
  id: string;
  title: string;
  /** The day it was cooked. */
  date: string;
  gaps: number;
}

/** The last meal cooked, whether or not its record has been made public. */
function lastFinished(household: Household, catalogue: Catalogue): Finished | null {
  const [waiting] = household.unpublished;
  const [last] = catalogue.cooks;
  const date = waiting && dateOf(Date.parse(waiting.finishedAt));
  if (waiting && date && (!last || date >= last.date)) {
    return { id: waiting.id, title: waiting.name ?? 'Your last meal', date, gaps: 0 };
  }
  if (!last) return null;
  const title = mealName(last, [], catalogue);
  return { id: last.id, title, date: last.date, gaps: last.gaps.length };
}

/** The last meal, while it is fresh enough to talk over. */
function toDebrief(last: Finished | null, today: string): ActionCardProps | null {
  if (!last) return null;
  const days = (Date.parse(today) - Date.parse(last.date)) / MS_IN_DAY;
  if (days < 0 || days > settings.debriefWithinDays) return null;
  return {
    label: 'Carry on',
    title: last.title,
    detail: [
      `Cooked on ${formatDate(last.date)}.`,
      last.gaps > 0 && `${count(last.gaps, 'detail is', 'details are')} still open.`,
    ]
      .filter(Boolean)
      .join(' '),
    action: { text: 'Talk it over', href: debriefPath(last.id) },
    now: true,
  };
}

const planCard = (plan: Plan, library: Library): ActionCardProps => ({
  label: `Planned · ${formatDate(plan.date)}`,
  title: mealName(
    plan,
    plan.courses.flatMap(({ dishes }) => dishes),
    library,
  ),
  detail: `For ${count(plan.headCount, 'person', 'people')}`,
  action: { text: 'Open the plan', href: withQuery(ROUTES.plan, { id: plan.id }) },
});

function toWaiting(household: Household, { cooks }: Catalogue): LinkRowProps[] {
  const last = cooks[0];
  const [unpublished] = household.unpublished;
  const shown = (n: number) => (n === 0 ? 'None' : String(n));
  /** Shown only when there is some, so that a person who left the page learns what became of it. */
  const work = (title: string, n: number) =>
    n > 0 ? [{ href: ROUTES.drafts, title, end: shown(n) }] : [];
  return [
    ...work('Being made now', household.beingMade),
    ...work('Could not be made', household.notMade),
    { href: ROUTES.drafts, title: 'Drafts to check', end: shown(household.draftsToCheck) },
    { href: ROUTES.proposals, title: 'Proposed changes', end: shown(household.proposedChanges) },
    ...(unpublished
      ? [
          {
            href: debriefPath(unpublished.id),
            title: 'Meals with no record yet',
            end: shown(household.unpublished.length),
          },
        ]
      : []),
    ...(last && last.gaps.length > 0
      ? [
          {
            href: debriefPath(last.id),
            title: 'Gaps in the last cook record',
            end: shown(last.gaps.length),
          },
        ]
      : []),
  ];
}

function toFavourites({ hearts }: Household, catalogue: Catalogue): TileProps[] {
  const { recipes, menus } = catalogue;
  const tiles = hearts.hearts.flatMap(({ target }) => {
    const recipe = target.level === 'recipe' ? recipes[target.id] : undefined;
    const menu = target.level === 'menu' ? menus[target.id] : undefined;
    const tile = recipe ? recipeTile(catalogue, recipe) : menu && menuTile(menu);
    return tile ? [{ ...tile, lovers: loversOf(hearts, target) }] : [];
  });
  // Two people can love the same thing.
  return [...new Map(tiles.map((tile) => [tile.href, tile])).values()];
}

const ideaTile =
  (catalogue: Catalogue) =>
  (idea: Idea): TileProps =>
    idea.kind === 'menu' ? menuTile(idea.menu) : recipeTile(catalogue, idea.recipe);

const aFew = <T>(items: T[]): T[] => items.slice(0, settings.shelfLength);

/** `household` is null on a device that is not signed in, which sees only what is public. */
export function toHomeView(
  catalogue: Catalogue,
  household: Household | null,
  now: number,
): HomeView {
  const { categories, cooks } = catalogue;
  const today = dateOf(now);
  const { planned, ideas } = upNext({
    plans: household?.plans ?? [],
    library: catalogue,
    categories,
    today,
    hearts: household?.hearts.hearts ?? [],
  });
  return {
    private: household && {
      me: toMe(household.person, household.face),
      notice: household.incomplete
        ? 'Some of this could not be fetched, so something may be missing.'
        : null,
      carryOn:
        household.cook === null
          ? toDebrief(lastFinished(household, catalogue), today)
          : cookingNow(),
      waiting: toWaiting(household, catalogue),
      planned: planned.slice(0, settings.plannedShown).map((plan) => planCard(plan, catalogue)),
      favourites: aFew(toFavourites(household, catalogue)),
    },
    ideas: aFew(ideas.map(ideaTile(catalogue))),
    recent: aFew(cooks.map((cook) => cookTile(cook, catalogue))),
    meals: categories.typeOfMeal.map((name) => ({
      href: recipesPath({ typeOfMeal: name }),
      label: name,
    })),
    seasons: categories.timeOfYear.map(({ name }) => ({
      href: recipesPath({ timeOfYear: name }),
      label: name,
    })),
    counts: countsText(catalogue),
  };
}
