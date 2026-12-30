import type { ComponentChildren } from 'preact';
import './search-row.css';

/** A search box with the one button that goes with it at the end of the line. */
export function SearchRow({ children }: { children: ComponentChildren }) {
  return <div class="search-row">{children}</div>;
}
