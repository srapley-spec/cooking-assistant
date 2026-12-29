import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { facePictures } from './face-pictures.ts';
import type { DesignTokens } from './tokens-to-css.ts';

const VIRTUAL_ID = 'virtual:faces';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

/** Serves the pictures of the faces, drawn from the icon's own heads on every build. */
export function faces(tokens: URL): Plugin {
  const file = fileURLToPath(tokens);
  return {
    name: 'faces',
    resolveId: (id) => (id === VIRTUAL_ID ? RESOLVED_ID : undefined),
    load(id) {
      if (id !== RESOLVED_ID) return undefined;
      this.addWatchFile(file);
      const design = JSON.parse(readFileSync(file, 'utf8')) as DesignTokens;
      return `export default ${JSON.stringify(facePictures(design))};`;
    },
  };
}
