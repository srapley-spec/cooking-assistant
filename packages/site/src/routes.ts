/** Every address in the site. The build writes a page for each, and navigation is drawn from it. */
export const ROUTES = {
  home: '/',
  recipes: '/recipes/',
  cook: '/cook/',
  now: '/now/',
  signIn: '/sign-in/',
} as const;

export type RouteName = keyof typeof ROUTES;

export const recipePath = (id: string): string => `${ROUTES.recipes}${id}`;

export const routeAt = (pathname: string): RouteName | undefined => {
  const wanted = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return (Object.keys(ROUTES) as RouteName[]).find((name) => ROUTES[name] === wanted);
};
