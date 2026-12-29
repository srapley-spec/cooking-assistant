import type { ComponentChildren } from 'preact';
import { classes } from './classes.ts';
import './opening-row.css';
import { StatusFlag, type Flag } from './status-flag.tsx';

interface OpeningRowProps {
  title: string;
  detail: string;
  /** Shown at the end of the row, such as an amount. */
  end: string;
  flags: Flag[];
  onPress: () => void;
  isOpen: boolean;
  /** What is under the row, where it does not open beside the list. */
  children?: ComponentChildren;
  /** Set where the row's subject opens beside the list. */
  beside?: boolean;
}

/** A row that opens in place, or shows its subject beside the list where there is room. */
export function OpeningRow(props: OpeningRowProps) {
  const { title, detail, end, flags, onPress, isOpen, children, beside } = props;
  return (
    <li class="row">
      <button
        type="button"
        class={classes('row__link', 'opening-row')}
        aria-expanded={beside ? undefined : isOpen}
        aria-current={beside && isOpen ? 'true' : undefined}
        onClick={onPress}
      >
        <span class="row__text">
          <span class="opening-row__title">{title}</span>
          <span class="caption">{detail}</span>
          {flags.map((flag) => (
            <StatusFlag key={flag.text} {...flag} />
          ))}
        </span>
        <span class="row__end">{end}</span>
      </button>
      {!beside && children && <div class="opening-row__inside">{children}</div>}
    </li>
  );
}
