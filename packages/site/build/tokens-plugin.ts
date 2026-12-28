import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { tokensToCss, type DesignTokens } from './tokens-to-css.ts';

const VIRTUAL_ID = 'virtual:tokens.css';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

/** Serves the design tokens as a stylesheet, generated on every build so it cannot go stale. */
export function designTokens(source: URL): Plugin {
  const file = fileURLToPath(source);
  return {
    name: 'design-tokens',
    resolveId: (id) => (id === VIRTUAL_ID ? RESOLVED_ID : undefined),
    load(id) {
      if (id !== RESOLVED_ID) return undefined;
      this.addWatchFile(file);
      return tokensToCss(JSON.parse(readFileSync(file, 'utf8')) as DesignTokens);
    },
  };
}
