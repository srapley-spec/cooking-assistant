import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { siteName } from './build/site-name-plugin.ts';
import { designTokens } from './build/tokens-plugin.ts';
import site from './site.config.json' with { type: 'json' };

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [siteName(site.name), designTokens(new URL(site.tokens, import.meta.url))],
  build: { outDir: 'dist', emptyOutDir: true },
});
