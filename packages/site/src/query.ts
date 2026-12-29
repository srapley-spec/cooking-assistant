import { useServices } from './services.ts';

/** One value from an address, such as `?id=`. */
export const valueIn = (search: string, name: string): string | undefined =>
  new URLSearchParams(search).get(name) ?? undefined;

/** What the address asks for, such as the plan to show. */
export const useQuery = (name: string): string | undefined =>
  valueIn(useServices().address.search, name);
