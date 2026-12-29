import type { ComponentChildren } from 'preact';
import './check-row.css';

interface CheckRowProps {
  text: string;
  detail?: string | undefined;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Such as a flag, at the end of the row. */
  children?: ComponentChildren;
}

/** One line to tick or untick. The whole row is the target. */
export function CheckRow({ text, detail, checked, onChange, children }: CheckRowProps) {
  return (
    <li class="row">
      <label class="check-row">
        <input
          type="checkbox"
          class="check-row__box"
          checked={checked}
          onChange={(event) => onChange(event.currentTarget.checked)}
        />
        <span class="row__text">
          <span class="check-row__name">{text}</span>
          {detail && <span class="caption">{detail}</span>}
        </span>
        {children}
      </label>
    </li>
  );
}
