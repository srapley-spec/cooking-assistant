import type { ComponentChildren } from 'preact';
import { classes } from './classes.ts';
import './layout.css';
import { InSection } from './text.tsx';

/** Cards one under another on a phone, side by side where there is room. */
export function CardGrid({ children }: { children: ComponentChildren }) {
  return <div class="card-grid">{children}</div>;
}

interface ListAndDetailProps {
  list: ComponentChildren;
  /** Give this only when `useDetailFits` says so. Without it the list has the page to itself. */
  detail?: ComponentChildren;
  /** For a list that is as much to read as its detail: half the width each. */
  even?: boolean;
}

/** The iPad's rule: the list on the left, what is selected on the right. */
export function ListAndDetail({ list, detail, even }: ListAndDetailProps) {
  return (
    <div
      class={classes(
        'list-detail',
        Boolean(detail) && 'list-detail--both',
        even && 'list-detail--even',
      )}
    >
      <div class="list-detail__list">{list}</div>
      {detail && <div class="list-detail__detail">{detail}</div>}
    </div>
  );
}

interface SideBySideProps {
  first: ComponentChildren;
  second: ComponentChildren;
  /** Half the width each. */
  even?: boolean;
}

/** Two halves of one screen, both always there: one after the other where there is no room. */
export function SideBySide({ first, second, even }: SideBySideProps) {
  return (
    <div class={classes('side-by-side', even && 'side-by-side--even')}>
      <div class="list-detail__list">{first}</div>
      <div class="list-detail__detail">{second}</div>
    </div>
  );
}

/** Part of a screen that cannot be used while it is about to be replaced. It can still be read. */
export function Held({ held, children }: { held: boolean; children: ComponentChildren }) {
  return (
    <fieldset class="list-detail__detail" disabled={held}>
      {children}
    </fieldset>
  );
}

/** A heading and what belongs under it. */
export function Section({ children }: { children: ComponentChildren }) {
  return (
    <section class="section">
      <InSection.Provider value={true}>{children}</InSection.Provider>
    </section>
  );
}
