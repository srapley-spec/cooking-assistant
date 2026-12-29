import type { Plugin } from 'vite';
import { readSiteData } from '../../site/build/site-data.ts';
import categories from '../../../tests/fixtures/categories/example-categories.json' with { type: 'json' };

const ID = 'virtual:catalogue';
const RESOLVED = `\0${ID}`;

/** The invented recipes, as the site's own build would write them. */
export function inventedCatalogue(folder: string): Plugin {
  return {
    name: 'invented-catalogue',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load: (id) =>
      id === RESOLVED
        ? `export default ${JSON.stringify({ ...readSiteData(folder), categories })}`
        : undefined,
  };
}
