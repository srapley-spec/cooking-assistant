import type { ComponentChildren } from 'preact';
import './folded.css';

interface FoldedProps {
  title: string;
  open?: boolean;
  children: ComponentChildren;
}

/** Something few people need, a tap away under its title. */
export function Folded({ title, open = false, children }: FoldedProps) {
  return (
    <details class="folded" open={open}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}
