import type { ComponentChildren } from 'preact';
import './button-row.css';

/** Buttons that belong together, sharing one line. */
export function ButtonRow({ children }: { children: ComponentChildren }) {
  return <div class="button-row">{children}</div>;
}
