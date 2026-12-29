/** Where the page is, and how it moves. Screens ask for this rather than using `location`. */
export interface Address {
  /** Such as `/recipes/`. */
  readonly path: string;
  /** What follows it, such as `?id=example`, or nothing. */
  readonly search: string;
  /** What follows `#`, without it. It never leaves the device, so a secret can go there. */
  readonly fragment: string;
  /** The whole address of a place in the site, to send to somebody. */
  full: (to: string) => string;
  /** Opens another address in the site. */
  go: (to: string) => void;
  /** Opens another address, so that Back does not return to this one. */
  replace: (to: string) => void;
  /** Notes in the address what the page now shows, without opening anything. */
  note: (to: string) => void;
}

/** Every address is a page of its own, so moving to one loads it. */
export function browserAddress({
  location,
  history,
}: Pick<Window, 'location' | 'history'>): Address {
  return {
    get path() {
      return location.pathname;
    },
    get search() {
      return location.search;
    },
    get fragment() {
      return location.hash.slice(1);
    },
    full: (to) => new URL(to, location.origin).href,
    go: (to) => location.assign(to),
    replace: (to) => location.replace(to),
    note: (to) => history.replaceState(null, '', to),
  };
}
