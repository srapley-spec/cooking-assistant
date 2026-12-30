import type { ComponentChildren } from 'preact';
import type { DishLook } from '../library/dish-look.ts';
import { CookedMark } from './cooked-mark.tsx';
import { DishPicture } from './dish-picture.tsx';
import './rows.css';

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

export function LinkRow({ href, title, detail, cooked, look, end, current, onOpen }: LinkRowProps) {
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
    </li>
  );
}

export function Rows({ children }: { children: ComponentChildren }) {
  return <ul class="rows">{children}</ul>;
}
