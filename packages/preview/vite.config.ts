/** Builds the whole app into one page that needs no server, for looking at on a phone or iPad. */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { faces } from '../site/build/faces-plugin.ts';
import { siteName } from '../site/build/site-name-plugin.ts';
import { designTokens } from '../site/build/tokens-plugin.ts';
import site from '../site/site.config.json' with { type: 'json' };
import { inventedCatalogue } from './build/catalogue-plugin.ts';
import { oneFile } from './build/one-file.ts';

const SITE = new URL('../site/', import.meta.url);
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('.'),
  plugins: [
    siteName(site.name),
    designTokens(new URL(site.tokens, SITE)),
    faces(new URL(site.tokens, SITE)),
    inventedCatalogue(fileURLToPath(new URL(site.exampleData, SITE))),
    oneFile(),
  ],
  resolve: {
    alias: [
      { find: '#server', replacement: here('server/index.ts') },
      { find: 'cloudflare:workers', replacement: here('server/cloudflare-workers.ts') },
      // Only tests use it, beside the made-up GitHub that is wanted from them.
      { find: /^\.\/app\.ts$/, replacement: here('server/no-tests.ts') },
      { find: /^.*\/mcp\/index\.ts$/, replacement: here('server/no-voice.ts') },
      { find: /^.*\/adapters\/claude\.ts$/, replacement: here('server/no-model.ts') },
    ],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2024',
    modulePreload: false,
    // The typefaces go inside the one page too, whatever their size.
    assetsInlineLimit: Number.POSITIVE_INFINITY,
  },
});
