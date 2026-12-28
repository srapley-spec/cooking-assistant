/** What the address asks for, such as `?id=` for the plan to show. */
export const queryValue = (name: string): string | undefined =>
  new URLSearchParams(location.search).get(name) ?? undefined;
