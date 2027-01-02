/** Every address in the site. The build writes a page for each, and navigation is drawn from it. */
export const ROUTES = {
  home: '/',
  recipes: '/recipes/',
  cook: '/cook/',
  now: '/now/',
  signIn: '/sign-in/',
  join: '/join/',
  week: '/week/',
  menu: '/menu/',
  editMenu: '/menu/edit/',
  adjust: '/adjust/',
  change: '/change/',
  plan: '/plan/',
  shop: '/shop/',
  people: '/people/',
  kitchen: '/kitchen/',
  devices: '/devices/',
  freezer: '/freezer/',
  addToFreezer: '/freezer/add/',
  cupboard: '/cupboard/',
  add: '/add/',
  newRecipe: '/new-recipe/',
  drafts: '/drafts/',
  ask: '/ask/',
  proposals: '/proposals/',
  debrief: '/debrief/',
} as const;

export type RouteName = keyof typeof ROUTES;

export const recipePath = (id: string): string => `${ROUTES.recipes}${id}`;

export const routeAt = (pathname: string): RouteName | undefined => {
  const wanted = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return (Object.keys(ROUTES) as RouteName[]).find((name) => ROUTES[name] === wanted);
};

/** Opens the site as whoever the invite is for. */
export const joinPath = (secret: string): string => `${ROUTES.join}#${secret}`;

/** The build writes one page per address, so what to show on it goes in the query. */
export function withQuery(path: string, query: Record<string, string | undefined>): string {
  const given = Object.entries(query).filter((entry): entry is [string, string] => !!entry[1]);
  return given.length === 0 ? path : `${path}?${new URLSearchParams(given).toString()}`;
}

/** The page of a meal that was cooked: what was saved about it, and where more is added. */
export const cookedPath = (cook: string): string => withQuery(ROUTES.debrief, { id: cook });

/** Home, just after a cook was deleted, so that it can offer to put it back. */
export const afterDeleting = (cook: string): string => withQuery(ROUTES.home, { deleted: cook });
