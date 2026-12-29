/** Where the page is, and how it moves. Screens ask for this rather than using `location`. */
export interface Address {
  /** Such as `/recipes/`. */
  readonly path: string;
  /** What follows it, such as `?id=example`, or nothing. */
  readonly search: string;
  /** What follows `#`, without it. It never leaves the device, so a secret can go there. */
  readonly fragment: string;
  /** Tells of a new one while the page stays. Returns a function that stops telling. */
  onFragment: (tell: (fragment: string) => void) => () => void;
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
  addEventListener,
  removeEventListener,
}: Pick<Window, 'location' | 'history' | 'addEventListener' | 'removeEventListener'>): Address {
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
    onFragment(tell) {
      const changed = () => tell(location.hash.slice(1));
      addEventListener('hashchange', changed);
      return () => removeEventListener('hashchange', changed);
    },
    full: (to) => new URL(to, location.origin).href,
    go: (to) => location.assign(to),
    replace: (to) => location.replace(to),
    note: (to) => history.replaceState(null, '', to),
  };
}
