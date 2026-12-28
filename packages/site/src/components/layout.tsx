import type { ComponentChildren } from 'preact';
import { classes } from './classes.ts';
import './layout.css';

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
