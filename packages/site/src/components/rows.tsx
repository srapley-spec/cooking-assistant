import type { ComponentChildren } from 'preact';
import type { DishLook } from '../library/dish-look.ts';
import { Card } from './card.tsx';
import { classes } from './classes.ts';
import { CookedMark } from './cooked-mark.tsx';
import { DishPicture } from './dish-picture.tsx';
import './rows.css';
import { dishTab } from './tab.tsx';

export interface LinkRowProps {
  href: string;
  title: string;
  detail?: string;
  /** For a recipe: whether anybody here has cooked it, where that is known. */
  cooked?: boolean | undefined;
  /** For a recipe: its picture, at the start of the row. */
  look?: DishLook;
  /** Shown at the end of the row, such as a count. */
  end?: string;
  current?: boolean;
  /** Set where the row's subject opens beside the list. The link still works in a new tab. */
  onOpen?: (() => void) | undefined;
}

const wantsNewTab = (event: MouseEvent) => event.metaKey || event.ctrlKey || event.shiftKey;

function RowLink({ href, title, detail, cooked, look, end, current, onOpen }: LinkRowProps) {
  return (
    <a
      class="row__link"
      href={href}
      aria-current={current ? 'true' : undefined}
      onClick={(event) => {
        if (!onOpen || wantsNewTab(event)) return;
        event.preventDefault();
        onOpen();
      }}
    >
      {look && <DishPicture look={look} shape="row" />}
      <span class="row__text">
        <span>{title}</span>
        {cooked === undefined ? (
          detail && <span class="caption">{detail}</span>
        ) : (
          <span class="row__marked">
            <CookedMark cooked={cooked} />
            {detail && <span class="caption">{detail}</span>}
          </span>
        )}
      </span>
      {end && <span class="row__end">{end}</span>}
    </a>
  );
}

export function LinkRow(row: LinkRowProps) {
  return (
    <li class="row">
      <RowLink {...row} />
    </li>
  );
}

/** A recipe's row as a card of its own in the tin, with its type of meal on the tab. */
export function CardRow(row: LinkRowProps) {
  const { tone = null, meal = null } = row.look ?? {};
  const tab = tone === null || meal === null ? {} : { tab: meal, tabTone: dishTab(tone) };
  return (
    <li class="row">
      <Card rows {...tab}>
        <RowLink {...row} />
      </Card>
    </li>
  );
}

export function Rows({ children, apart }: { children: ComponentChildren; apart?: boolean }) {
  return <ul class={classes('rows', apart && 'rows--apart')}>{children}</ul>;
}
