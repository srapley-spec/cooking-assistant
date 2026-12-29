import { fileURLToPath } from 'node:url';
import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';
import { TEST_BINDINGS } from './packages/worker/test/bindings.ts';

const include = ['**/*.test.{ts,tsx}'];
const inNode = (name: string, root: string) => ({ test: { name, root, include } });

const workerConfig = fileURLToPath(new URL('packages/worker/wrangler.jsonc', import.meta.url));

export default defineConfig({
  test: {
    projects: [
      inNode('core', 'packages/core'),
      inNode('site', 'packages/site'),
      inNode('preview', 'packages/preview'),
      inNode('tools', 'tools'),
      {
        // Runs inside the Workers runtime.
        plugins: [
          cloudflareTest({
            wrangler: { configPath: workerConfig },
            miniflare: { bindings: TEST_BINDINGS },
          }),
        ],
        test: {
          name: 'worker',
          root: 'packages/worker',
          include,
          setupFiles: ['test/load-worker.ts'],
        },
      },
    ],
  },
});
