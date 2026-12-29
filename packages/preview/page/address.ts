/** Moves between screens inside one page, which has one address whatever it shows. */
import type { Address } from '../../site/src/address.ts';
import { Store } from '../../site/src/store.ts';

const parse = (to: string): URL => new URL(to, 'https://page.invalid');

export interface PageAddress extends Address {
  /** Counts the screens opened, so that opening one again starts it afresh. */
  readonly opened: Store<number>;
}

/** Back goes to the screen before, as it would on the site. */
export function pageAddress(host: Window, start: string): PageAddress {
  let at = parse(start);
  const opened = new Store(0);
  const show = (to: string) => {
    at = parse(to);
    opened.set(opened.value + 1);
    host.scrollTo(0, 0);
  };
  host.history.replaceState(start, '');
  host.addEventListener('popstate', ({ state }) => show(typeof state === 'string' ? state : start));

  return {
    opened,
    get path() {
      return at.pathname;
    },
    get search() {
      return at.search;
    },
    get fragment() {
      return at.hash.slice(1);
    },
    // Every move here opens a screen afresh.
    onFragment: () => () => undefined,
    full: (to) => parse(to).href,
    go(to) {
      host.history.pushState(to, '');
      show(to);
    },
    replace(to) {
      host.history.replaceState(to, '');
      show(to);
    },
    note(to) {
      host.history.replaceState(to, '');
      at = parse(to);
    },
  };
}

/** A link inside the site opens a screen here. Any other is left alone. */
export function followLinks(document: Document, address: Address): void {
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href^="/"]') : null;
    if (!link || event.defaultPrevented) return;
    event.preventDefault();
    address.go(link.getAttribute('href') ?? '/');
  });
}
