import type { Plugin } from 'vite';
import { readSiteData } from '../../site/build/site-data.ts';
import categories from '../../../tests/fixtures/categories/example-categories.json' with { type: 'json' };

const ID = 'virtual:catalogue';
const RESOLVED = `\0${ID}`;

/** As the site's own build would write it, without pictures: the preview is one file and has none. */
function invented(folder: string) {
  return { ...readSiteData(folder), categories, found: {} };
}

/** The invented recipes, for the screens to read. */
export function inventedCatalogue(folder: string): Plugin {
  return {
    name: 'invented-catalogue',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load: (id) =>
      id === RESOLVED ? `export default ${JSON.stringify(invented(folder))}` : undefined,
  };
}
