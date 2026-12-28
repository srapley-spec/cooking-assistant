/**
 * The Worker is loaded by the first request a test file sends, which took most of five seconds
 * on GitHub's runner. Loading it here keeps that out of the first test's own time limit.
 */
import { exports } from 'cloudflare:workers';
import { beforeAll } from 'vitest';
import { TEST_BINDINGS } from './bindings.ts';

const LOAD_LIMIT_MS = 30_000;

beforeAll(async () => {
  await exports.default.fetch(
    `${TEST_BINDINGS.PUBLIC_ORIGIN}/.well-known/oauth-authorization-server`,
  );
}, LOAD_LIMIT_MS);
