import { CATALOGUE_FILE, type Catalogue } from './catalogue.ts';

type Fetch = (path: string) => Promise<Response>;

/** Asks for the catalogue once for the life of the page. A failure is forgotten, so asking again tries again. */
export function createCatalogueLoader(fetch: Fetch): () => Promise<Catalogue> {
  let asked: Promise<Catalogue> | undefined;

  async function load(): Promise<Catalogue> {
    const response = await fetch(`/${CATALOGUE_FILE}`);
    if (!response.ok) throw new Error(`The catalogue answered ${response.status}`);
    return (await response.json()) as Catalogue;
  }

  return () => {
    asked ??= load().catch((error: unknown) => {
      asked = undefined;
      throw error;
    });
    return asked;
  };
}
