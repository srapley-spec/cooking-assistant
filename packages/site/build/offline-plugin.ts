import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build, type Plugin } from 'vite';
import { PICTURES } from './found-pictures.ts';

const WORKER = fileURLToPath(new URL('../src/offline/service-worker.ts', import.meta.url));

interface Emitted {
  type: string;
  code?: string;
  source?: string | Uint8Array;
}

/**
 * Recipe pages are kept only while they are being cooked, and pictures of dishes not at all: the
 * tile shows without them. Everything else is kept always.
 */
const isKept = (file: string): boolean =>
  !file.endsWith('.txt') &&
  !file.startsWith(`${PICTURES}/`) &&
  (!file.startsWith('recipes/') || file === 'recipes/index.html');

/** A page is asked for by its folder, so it is kept under that name. */
const address = (file: string): string => `/${file.replace(/(^|\/)index\.html$/, '$1')}`;

function versionOf(files: [string, Emitted][]): string {
  const hash = createHash('sha256');
  for (const [name, file] of files) hash.update(name).update(file.code ?? file.source ?? '');
  return hash.digest('hex').slice(0, 16);
}

/** One plain script, because not every browser runs a service worker made of modules. */
async function bundle(define: Record<string, string>): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    define,
    build: { write: false, lib: { entry: WORKER, formats: ['iife'], name: 'offline' } },
  });
  const [output] = Array.isArray(result) ? result : [result];
  if (!('output' in output)) throw new Error('The service worker did not build');
  return output.output[0].code;
}

/** Writes /sw.js, which knows every file of this build. Goes after everything that adds files. */
export function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    async generateBundle(_, files) {
      const kept = Object.entries(files)
        .filter(([name]) => isKept(name))
        .sort(([a], [b]) => a.localeCompare(b));
      const source = await bundle({
        __SITE_FILES__: JSON.stringify(kept.map(([name]) => address(name))),
        __SITE_VERSION__: JSON.stringify(versionOf(kept)),
      });
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}
