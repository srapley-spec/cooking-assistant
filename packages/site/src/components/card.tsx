import type { ComponentChildren } from 'preact';
import { classes } from './classes.ts';
import './card.css';

interface CardProps {
  children: ComponentChildren;
  /**
   * `now` marks the one thing in progress; `accent` an ordinary card with the ember edge;
   * `dark` a card that leads out of the app.
   */
  tone?: 'plain' | 'accent' | 'now' | 'planned' | 'safety' | 'sunken' | 'dark';
  /** For a card that holds rows, which bring their own padding top and bottom. */
  rows?: boolean;
  /** For rows that reach the card's edges, such as ones with a coloured edge of their own. */
  flush?: boolean;
  label?: string;
  /** A word or two on a tab standing above the card, saying what kind of card it is. */
  tab?: string;
  /** The tab's colour. The word is what tells cards apart; the colour only helps. */
  tabTone?: TabTone;
}

export type TabTone = 'butter' | 'sage' | 'blush' | 'sky' | 'accent';

export function Card({
  children,
  tone = 'plain',
  rows,
  flush,
  label,
  tab,
  tabTone = 'sage',
}: CardProps) {
  return (
    <section
      class={classes(
        'card',
        `card--${tone}`,
        rows && 'card--rows',
        flush && 'card--flush',
        tab !== undefined && `card--tabbed card--tab-${tabTone}`,
      )}
      aria-label={label}
    >
      {tab !== undefined && <p class="card__tab">{tab}</p>}
      {children}
    </section>
  );
}
