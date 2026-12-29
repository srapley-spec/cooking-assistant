import type { ComponentChildren } from 'preact';
import './rows.css';

export interface LinkRowProps {
  href: string;
  title: string;
  detail?: string;
  /** Shown at the end of the row, such as a count. */
  end?: string;
  current?: boolean;
  /** Set where the row's subject opens beside the list. The link still works in a new tab. */
  onOpen?: (() => void) | undefined;
}

const wantsNewTab = (event: MouseEvent) => event.metaKey || event.ctrlKey || event.shiftKey;

export function LinkRow({ href, title, detail, end, current, onOpen }: LinkRowProps) {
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
        <span class="row__text">
          <span>{title}</span>
          {detail && <span class="caption">{detail}</span>}
        </span>
        {end && <span class="row__end">{end}</span>}
      </a>
    </li>
  );
}

export function Rows({ children }: { children: ComponentChildren }) {
  return <ul class="rows">{children}</ul>;
}
