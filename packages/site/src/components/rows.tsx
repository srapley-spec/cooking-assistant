import { StatusFlag, type Flag } from './status-flag.tsx';
import type { ComponentChildren } from 'preact';
import type { DishLook } from '../library/dish-look.ts';
import { CookedMark } from './cooked-mark.tsx';
import { DishPicture } from './dish-picture.tsx';
import './rows.css';
import { dishTab, RowTab } from './tab.tsx';

export interface LinkRowProps {
  href: string;
  title: string;
  detail?: string;
  /**
   * For a recipe: what is known about allergens in it. Somebody relies on these words, so they have
   * a line of their own and are never cut short.
   */
  allergens?: string;
  /** For a recipe: which of those it can be made without. Its own page says how. */
  canBeMade?: Flag[];
  /** For a recipe: whether anybody here has cooked it, where that is known. */
  cooked?: boolean | undefined;
  /** For a recipe: its picture, at the start of the row, and its type of meal on a small tab. */
  look?: DishLook;
  /** Shown at the end of the row, such as a count. */
  end?: string;
  current?: boolean;
  /** Set where the row's subject opens beside the list. The link still works in a new tab. */
  onOpen?: (() => void) | undefined;
}

const wantsNewTab = (event: MouseEvent) => event.metaKey || event.ctrlKey || event.shiftKey;

type Marks = Pick<LinkRowProps, 'detail' | 'cooked' | 'look' | 'allergens' | 'canBeMade'>;

/**
 * Under a row's title: for a recipe its small tab and whether it has been cooked, then the detail,
 * on one line; then what is known about allergens, in full.
 */
function RowMarks({ allergens, canBeMade = [], ...marks }: Marks) {
  return (
    <>
      <MarksLine {...marks} />
      {allergens && <span class="caption row__allergens">{allergens}</span>}
      {canBeMade.map((flag) => (
        <span key={flag.text}>
          <StatusFlag {...flag} />
        </span>
      ))}
    </>
  );
}

function MarksLine({ detail, cooked, look }: Omit<Marks, 'allergens' | 'canBeMade'>) {
  const { tone = null, meal = null } = look ?? {};
  const tab = tone !== null && meal !== null && <RowTab tone={dishTab(tone)}>{meal}</RowTab>;
  const words = detail && <span class="caption">{detail}</span>;
  if (!tab && cooked === undefined) return <>{words}</>;
  return (
    <span class="row__marked">
      {tab}
      {cooked !== undefined && <CookedMark cooked={cooked} />}
      {words}
    </span>
  );
}

export function LinkRow({ href, title, end, current, onOpen, ...marks }: LinkRowProps) {
  return (
    <li class="row">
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
        {marks.look && <DishPicture look={marks.look} shape="row" />}
        <span class="row__text">
          <span class="title-clamp">{title}</span>
          <RowMarks {...marks} />
        </span>
        {end && <span class="row__end">{end}</span>}
      </a>
    </li>
  );
}

export function Rows({ children }: { children: ComponentChildren }) {
  return <ul class="rows">{children}</ul>;
}
