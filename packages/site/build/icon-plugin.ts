import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { appIcon } from './app-icon.ts';
import { ICON_FILES, ICON_LINKS } from './icon-links.ts';
import type { DesignTokens } from './tokens-to-css.ts';

/**
 * Gives the site its icon: the drawing made from the design tokens on every build, and the
 * home-screen picture of it, which `npm run generate:icon` draws.
 */
export function icon(tokens: URL, touchIcon: URL): Plugin {
  return {
    name: 'icon',
    transformIndexHtml: () =>
      ICON_LINKS.map((attrs) => ({ tag: 'link', attrs, injectTo: 'head' as const })),
    generateBundle() {
      const design = JSON.parse(readFileSync(fileURLToPath(tokens), 'utf8')) as DesignTokens;
      this.emitFile({
        type: 'asset',
        fileName: ICON_FILES.drawing,
        source: appIcon(design, 'light'),
      });
      this.emitFile({
        type: 'asset',
        fileName: ICON_FILES.touch,
        source: readFileSync(fileURLToPath(touchIcon)),
      });
    },
  };
}
