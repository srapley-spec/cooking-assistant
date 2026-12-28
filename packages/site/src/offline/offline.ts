import { recipePath } from '../routes.ts';
import { RECIPE_CACHE } from './recipe-cache.ts';

export interface Offline {
  /** Keeps the pages of these recipes, and no others, for reading with no signal. */
  keepRecipes: (ids: string[]) => Promise<void>;
}

type Caches = Pick<CacheStorage, 'open'>;

export function createOffline(caches: Caches | undefined): Offline {
  return {
    keepRecipes: async (ids) => {
      if (!caches) return;
      try {
        const cache = await caches.open(RECIPE_CACHE);
        const wanted = ids.map(recipePath);
        const held = await cache.keys();
        const others = held.filter(({ url }) => !wanted.includes(new URL(url).pathname));
        await Promise.all(others.map((request) => cache.delete(request)));
        // With no signal the pages already held stay, and one missing page does not lose the rest.
        await Promise.allSettled(wanted.map((path) => cache.add(path)));
      } catch {
        // Storage can be full or forbidden. The steps of the cook are kept separately.
      }
    },
  };
}

/** Without a service worker, as in some app frames, the site only opens with a connection. */
export function startServiceWorker(container: ServiceWorkerContainer | undefined): void {
  container?.register('/sw.js').catch(() => undefined);
}
