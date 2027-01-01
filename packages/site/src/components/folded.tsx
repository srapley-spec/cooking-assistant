import type { ComponentChildren } from 'preact';
import './folded.css';

interface FoldedProps {
  title: string;
  /** A few words beside the title, on what is inside. */
  note?: string | undefined;
  open?: boolean | undefined;
  children: ComponentChildren;
}

/** Something few people need, a tap away under its title. */
export function Folded({ title, note, open = false, children }: FoldedProps) {
  return (
    <details class="folded" open={open}>
      <summary>
        <span class="folded__title">{title}</span>
        {note && <span class="folded__note">{note}</span>}
      </summary>
      {children}
    </details>
  );
}
