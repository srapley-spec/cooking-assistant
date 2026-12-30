import { fileURLToPath } from 'node:url';
import { runnerImport, type Plugin, type Rolldown } from 'vite';
import { CATALOGUE_FILE } from '../src/catalogue/catalogue.ts';
import { ROUTES, recipePath } from '../src/routes.ts';
import { pictureFiles } from './found-pictures.ts';
import { recipeDocument } from './recipe-document.ts';
import { readSiteData } from './site-data.ts';

type Renderer = typeof import('../src/recipe-page/render.tsx');
type File = readonly [fileName: string, source: string | Uint8Array];

const RENDERER = fileURLToPath(new URL('../src/recipe-page/render.tsx', import.meta.url));

/** The pages link to the site's stylesheet, so drawing them needs none of their own. */
const withoutStyles: Plugin = {
  name: 'without-styles',
  enforce: 'pre',
  resolveId: (id) => (id.endsWith('.css') ? '\0no-styles' : undefined),
  load: (id) => (id === '\0no-styles' ? '' : undefined),
};

const asFile = (path: string): string => path.replace(/^\//, '');

function stylesheets(bundle: Rolldown.OutputBundle): string[] {
  return Object.keys(bundle)
    .filter((file) => file.endsWith('.css'))
    .map((file) => `/${file}`);
}

/** The script that adds, to a recipe's own page, what a signed-in household can do with it. */
export const RECIPE_SCRIPT = 'recipe-page';

function recipeScript(bundle: Rolldown.OutputBundle): string {
  const script = Object.values(bundle).find(
    (file) => file.type === 'chunk' && file.isEntry && file.name === RECIPE_SCRIPT,
  );
  if (!script) throw new Error('The build produced no script for recipe pages');
  return `/${script.fileName}`;
}

/** The app is one page; each route gets a copy, so any address can be opened directly. */
function routePages(bundle: Rolldown.OutputBundle): File[] {
  const page = bundle['index.html'];
  if (page?.type !== 'asset') throw new Error('The build produced no index.html');
  const html = page.source.toString();
  return Object.values(ROUTES)
    .filter((path) => path !== ROUTES.home)
    .map((path) => [`${asFile(path)}index.html`, html]);
}

/** Writes each recipe as a page and as text, a list of them all, and the data the screens read. */
export function pages(dataFolder: string, siteName: string): Plugin {
  return {
    name: 'pages',
    apply: 'build',
    enforce: 'post',
    async generateBundle(_, bundle) {
      const { module } = await runnerImport<Renderer>(RENDERER, {
        configFile: false,
        logLevel: 'error',
        plugins: [withoutStyles],
      });
      const catalogue = readSiteData(dataFolder);
      const links = { stylesheets: stylesheets(bundle), script: recipeScript(bundle) };
      const recipes = Object.values(catalogue.recipes);
      const files: File[] = [
        ...routePages(bundle),
        ...pictureFiles(dataFolder, Object.keys(catalogue.found ?? {})),
        ...recipes.flatMap((recipe): File[] => {
          const path = asFile(recipePath(recipe.id));
          const rendered = module.renderRecipe(recipe, catalogue);
          return [
            [`${path}.html`, recipeDocument(rendered, siteName, links)],
            [`${path}.txt`, rendered.text],
          ];
        }),
        [
          `${asFile(ROUTES.recipes)}index.txt`,
          `${recipes.map(({ id, name }) => `${name}: ${recipePath(id)}.txt`).join('\n')}\n`,
        ],
        [CATALOGUE_FILE, JSON.stringify(catalogue)],
      ];
      for (const [fileName, source] of files) this.emitFile({ type: 'asset', fileName, source });
    },
  };
}
