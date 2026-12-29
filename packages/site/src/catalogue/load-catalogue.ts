import { CATALOGUE_FILE, type Catalogue, type StoredNow } from './catalogue.ts';
import { withStoredNow } from './stored-now.ts';

type Fetch = (path: string) => Promise<Response>;

/** Asks once for the life of the page. A failure is forgotten, so asking again tries again. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let asked: Promise<T> | undefined;
  return () => {
    asked ??= load().catch((error: unknown) => {
      asked = undefined;
      throw error;
    });
    return asked;
  };
}

/** The catalogue the build wrote. */
export function createCatalogueLoader(fetch: Fetch): () => Promise<Catalogue> {
  return once(async () => {
    const response = await fetch(`/${CATALOGUE_FILE}`);
    if (!response.ok) throw new Error(`The catalogue answered ${response.status}`);
    return (await response.json()) as Catalogue;
  });
}

/**
 * The built catalogue with what has been saved since. `storedNow` answers null on a device that is
 * not signed in. If it fails, the built catalogue is still everything that was there at the build.
 */
export function withSavedSince(
  loadBuilt: () => Promise<Catalogue>,
  storedNow: () => Promise<StoredNow | null>,
): () => Promise<Catalogue> {
  return once(async () => {
    const [built, now] = await Promise.all([loadBuilt(), storedNow().catch(() => null)]);
    return now ? withStoredNow(built, now) : built;
  });
}
