import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { icon } from './build/icon-plugin.ts';
import { offline } from './build/offline-plugin.ts';
import { pages } from './build/pages-plugin.ts';
import { siteName } from './build/site-name-plugin.ts';
import { designTokens } from './build/tokens-plugin.ts';
import site from './site.config.json' with { type: 'json' };

const here = (path: string) => new URL(path, import.meta.url);

/** Real recipes come from DATA_DIR. Without it the site is built from invented ones. */
const dataFolder = process.env['DATA_DIR'] ?? fileURLToPath(here(site.exampleData));

export default defineConfig({
  root: fileURLToPath(here('.')),
  plugins: [
    siteName(site.name),
    designTokens(here(site.tokens)),
    icon(here(site.tokens), here(site.touchIcon)),
    pages(dataFolder, site.name),
    offline(),
  ],
  build: { outDir: 'dist', emptyOutDir: true },
});
