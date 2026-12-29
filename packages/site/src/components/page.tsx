import type { ComponentChildren } from 'preact';
import { ROUTES, type RouteName } from '../routes.ts';
import { classes } from './classes.ts';
import './page.css';
import { Label } from './text.tsx';

const NAVIGATION: { route: RouteName; label: string }[] = [
  { route: 'home', label: 'Home' },
  { route: 'recipes', label: 'Recipes' },
  { route: 'cook', label: 'Cook' },
  { route: 'kitchen', label: 'Kitchen' },
  { route: 'people', label: 'People' },
];

/** One set of links: a bar along the bottom on a phone, a sidebar on an iPad. */
function Navigation({ current }: { current: RouteName | undefined }) {
  return (
    <nav class="navigation" aria-label="Main">
      {NAVIGATION.map(({ route, label }) => (
        <a key={route} href={ROUTES[route]} aria-current={route === current ? 'page' : undefined}>
          {label}
        </a>
      ))}
    </nav>
  );
}

/**
 * A screen left open in the kitchen: all of the screen, no navigation, and a way out.
 */
export function KitchenPage({
  title,
  onward,
  children,
}: Pick<PageProps, 'title' | 'children'> & { onward?: { href: string; text: string } }) {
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
      {children}
    </main>
  );
}

interface PageProps {
  title: string;
  /** The small line above the title. */
  label?: string;
  current?: RouteName;
  children: ComponentChildren;
  /** Uses the whole width, for a list beside its detail. */
  wide?: boolean;
}

/** The frame every screen sits in: navigation, margins and its one title. */
export function Page({ title, label, current, children, wide }: PageProps) {
  return (
    <div class="shell">
      <Navigation current={current} />
      <main class={classes('page', wide && 'page--wide')}>
        <header>
          {label && <Label>{label}</Label>}
          <h1 class="page__title">{title}</h1>
        </header>
        {children}
      </main>
    </div>
  );
}
