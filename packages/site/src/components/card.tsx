import type { ComponentChildren } from 'preact';
import { classes } from './classes.ts';
import './card.css';

interface CardProps {
  children: ComponentChildren;
  /** `now` marks the one thing in progress; `accent` an ordinary card with the ember edge. */
  tone?: 'plain' | 'accent' | 'now' | 'planned' | 'safety';
  /** For a card that holds rows, which bring their own padding top and bottom. */
  rows?: boolean;
  label?: string;
}

export function Card({ children, tone = 'plain', rows, label }: CardProps) {
  return (
    <section class={classes('card', `card--${tone}`, rows && 'card--rows')} aria-label={label}>
      {children}
    </section>
  );
}
