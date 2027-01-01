/**
 * Only for tools/real-assistant/run.ts: the run that asks the real assistant. It is the Worker's
 * test project with the run's key and meter bound, and it includes only `*.real.ts`.
 */
import { fileURLToPath } from 'node:url';
import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';
import { TEST_BINDINGS } from './packages/worker/test/bindings.ts';

const workerConfig = fileURLToPath(new URL('packages/worker/wrangler.jsonc', import.meta.url));
const { REAL_ASSISTANT_KEY = '', REAL_ASSISTANT_METER = '' } = process.env;

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: workerConfig },
      miniflare: {
        bindings: { ...TEST_BINDINGS, MODEL_API_KEY: REAL_ASSISTANT_KEY, REAL_ASSISTANT_METER },
      },
    }),
  ],
  test: {
    name: 'real-assistant',
    root: 'packages/worker',
    include: ['**/*.real.ts'],
    setupFiles: ['test/load-worker.ts'],
    fileParallelism: false,
  },
});
