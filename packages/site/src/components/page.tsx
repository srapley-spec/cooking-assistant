import type { ComponentChildren } from 'preact';
import { ROUTES, type RouteName } from '../routes.ts';
import { classes } from './classes.ts';
import './page.css';
import { MealHeader, type MealHeading } from './meal-header.tsx';
import { MealSteps } from './meal-steps.tsx';
import { Label } from './text.tsx';

interface Place {
  route: RouteName;
  label: string;
  /** Spoken name, when the visible word is not enough on its own. */
  spoken?: string;
}

/** Looking at recipes, adding them and getting ideas: the simple part of the app. */
const RECIPES: Place[] = [
  { route: 'home', label: 'Home' },
  { route: 'recipes', label: 'Recipes' },
  { route: 'add', label: 'Add', spoken: 'Add a recipe' },
  { route: 'newRecipe', label: 'Ideas', spoken: 'Get ideas for what to cook' },
];

/** Buying the food and cooking it: everything else. */
const COOKING: Place[] = [
  { route: 'week', label: 'Week' },
  { route: 'cook', label: 'Cook' },
];

/** The two parts of the one app, in the order the bar shows them (D202). */
const PARTS = [
  { name: 'Recipes', places: RECIPES },
  { name: 'Cooking', places: COOKING },
];

/** Set up once, so on a phone they are reached from the foot of Home instead. */
const SET_UP: Place[] = [
  { route: 'kitchen', label: 'Kitchen' },
  { route: 'people', label: 'People' },
];

function Places({ places, current }: { places: Place[]; current: RouteName | undefined }) {
  return (
    <>
      {places.map(({ route, label, spoken }) => (
        <a
          key={route}
          class={route === 'add' ? 'navigation__main-action' : undefined}
          href={ROUTES[route]}
          aria-label={spoken}
          aria-current={route === current ? 'page' : undefined}
        >
          {label}
        </a>
      ))}
    </>
  );
}

/** One set of links: a bar along the bottom on a phone, a sidebar on an iPad. */
function Navigation({ current }: { current: RouteName | undefined }) {
  return (
    <nav class="navigation" aria-label="Main">
      {PARTS.map(({ name, places }) => (
        <div
          key={name}
          class="navigation__part"
          role="group"
          aria-label={name}
          style={{ '--places': places.length }}
        >
          <Label>{name}</Label>
          <Places places={places} current={current} />
        </div>
      ))}
      <div class="navigation__set-up">
        <Label>Set up</Label>
        <Places places={SET_UP} current={current} />
      </div>
    </nav>
  );
}

/**
 * A screen left open in the kitchen: all of the screen, no navigation, and a way out.
 */
export function KitchenPage({
  title,
  onward,
  meal,
  children,
}: Pick<PageProps, 'title' | 'meal' | 'children'> & { onward?: { href: string; text: string } }) {
  return (
    <main class="kitchen">
      <header class="kitchen__head">
        <h1 class="kitchen__title">{title}</h1>
        <span class="kitchen__links">
          {onward && (
            <a class="text-link" href={onward.href}>
              {onward.text}
            </a>
          )}
          <a class="text-link" href={ROUTES.home}>
            Home
          </a>
        </span>
      </header>
      {meal && <MealSteps meal={meal} />}
      {children}
    </main>
  );
}

interface PageProps {
  title: string;
  /** The small line above the title. */
  label?: string;
  current?: RouteName;
  /** The meal this is a screen of, so that any other stage of it is one tap away. */
  meal?: MealHeading | undefined;
  children: ComponentChildren;
  /** What sits in the top right, beside the title. */
  corner?: ComponentChildren;
  /** Uses the whole width, for a list beside its detail. */
  wide?: boolean;
}

/** The frame every screen sits in: navigation, margins and its one title. */
export function Page({ title, label, current, meal, corner, children, wide }: PageProps) {
  return (
    <div class="shell">
      <Navigation current={current} />
      <main class={classes('page', wide && 'page--wide')}>
        {meal && <MealHeader meal={meal} />}
        <header class="page__head">
          <div>
            {label && <Label>{label}</Label>}
            <h1 class="page__title">{title}</h1>
          </div>
          {corner}
        </header>
        {children}
      </main>
    </div>
  );
}
