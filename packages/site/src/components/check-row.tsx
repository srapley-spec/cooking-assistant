import type { ComponentChildren } from 'preact';
import './check-row.css';
import { StatusFlag } from './status-flag.tsx';

interface CheckRowProps {
  text: string;
  detail?: string | undefined;
  checked: boolean;
  /** Something to notice about it, under the rest. */
  note?: string | null;
  onChange: (checked: boolean) => void;
  /** Such as a flag, at the end of the row. */
  children?: ComponentChildren;
}

/** One line to tick or untick. The whole row is the target. */
export function CheckRow({ text, detail, note, checked, onChange, children }: CheckRowProps) {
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
          {note && <StatusFlag text={note} tone="planned" />}
        </span>
        {children}
      </label>
    </li>
  );
}
