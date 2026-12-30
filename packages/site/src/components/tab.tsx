import './tab.css';

/** The named colours, and the colour of a type of meal by its place in the household's list. */
export type TabTone = 'butter' | 'sage' | 'blush' | 'sky' | 'accent' | `dish-${number}`;

/** The same colour a dish's tile has, so that a tab and a tile never disagree. */
export const dishTab = (tone: number): TabTone => `dish-${tone}`;

/** For whatever the tab stands on: it makes room above itself and takes the tab's colour. */
export const tabbed = (tone: TabTone) => `tabbed tabbed--${tone}`;

/** The same tab, small, in a line of a row: for a list where a card each would take too much room. */
export function RowTab({ tone, children }: { tone: TabTone; children: string }) {
  return <span class={`tab tab--in-line tabbed--${tone}`}>{children}</span>;
}

/** A word or two standing above a card, as on an index card in a tin. */
export function Tab({ children }: { children: string }) {
  return <span class="tab">{children}</span>;
}
