import { useServices } from './services.ts';

/** What the address asks for, such as `?id=` for the plan to show. */
export const useQuery = (name: string): string | undefined =>
  new URLSearchParams(useServices().address.search).get(name) ?? undefined;
