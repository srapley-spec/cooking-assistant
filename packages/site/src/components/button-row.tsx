import type { ComponentChildren } from 'preact';
import './button-row.css';

/** Buttons side by side, sharing the width. */
export function ButtonRow({ children }: { children: ComponentChildren }) {
  return <div class="button-row">{children}</div>;
}
