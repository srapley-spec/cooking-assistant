/** A signed-in client of the real Worker, for tests. */
import { env, exports } from 'cloudflare:workers';
import type { CookMode, CookState } from '@cooking-assistant/core';
import { expect, vi } from 'vitest';
import { TEST_BINDINGS } from './bindings.ts';

export const ORIGIN = TEST_BINDINGS.PUBLIC_ORIGIN;
const API = `${ORIGIN}/api/v1`;

const migrations = import.meta.glob<string>('../migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** An empty store, as a new deployment would have. */
export async function freshStore() {
  const { results } = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB '_*' AND name NOT GLOB 'sqlite_*'",
  ).all<{ name: string }>();
  await env.DB.exec('PRAGMA foreign_keys = OFF');
  for (const { name } of results) await env.DB.exec(`DROP TABLE ${name}`);
  for (const [, sql] of Object.entries(migrations).sort()) {
    const statements = sql.replaceAll(/--.*$/gm, '').split(';');
    for (const statement of statements.filter((text) => text.trim())) {
      await env.DB.prepare(statement).run();
    }
  }
}

export interface CallOptions {
  token?: string | undefined;
  body?: unknown;
  headers?: Record<string, string>;
}

export function call(method: string, path: string, { token, body, headers }: CallOptions = {}) {
  return exports.default.fetch(`${API}${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...headers },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
}

export async function signIn(name = 'Test phone'): Promise<{ id: string; token: string }> {
  const response = await call('POST', '/devices', {
    body: { code: TEST_BINDINGS.HOUSEHOLD_CODE, name },
  });
  expect(response.status).toBe(201);
  return response.json();
}

export interface Client {
  id: string;
  token: string;
  cook: string;
  get: (path: string) => Promise<Response>;
  post: (path: string, body?: unknown) => Promise<Response>;
  put: (path: string, body?: unknown) => Promise<Response>;
  state: () => Promise<CookState>;
}

/** Signs in and starts the example cook. Paths are below that cook. */
export async function startCook(mode: CookMode = 'home'): Promise<Client> {
  const { id, token } = await signIn();
  const started = await call('POST', '/cooks', { token, body: { plan: 'example', mode } });
  expect(started.status).toBe(201);
  const { id: cook } = await started.json<{ id: string }>();
  const ask = (method: string) => (path: string, body?: unknown) =>
    call(method, `/cooks/${cook}${path}`, { token, body });
  const get = ask('GET');
  return {
    ...{ id, token, cook, get, post: ask('POST'), put: ask('PUT') },
    state: async () => (await get('/state')).json(),
  };
}

export const house = (method: string, path: string, body?: unknown) =>
  call(method, path, { token: TEST_BINDINGS.HA_INGEST_SECRET, body });

/** A request the Worker sent to the outside world. */
export interface Sent {
  url: string;
  method: string;
  headers: Headers;
  redirect: string;
  body: Promise<string>;
}

type Answer = (url: string, request: Request) => Response | Promise<Response>;

/** Catches everything the Worker sends out, and answers for the outside world. */
export function fakeOutside(answer: Answer = () => new Response()) {
  const sent: Sent[] = [];
  vi.stubGlobal('fetch', (input: RequestInfo, init?: RequestInit) => {
    const request = new Request(input, init);
    const { url, method, redirect } = request;
    const asked = request.clone();
    sent.push({ url, method, redirect, headers: request.headers, body: request.text() });
    return Promise.resolve(answer(url, asked));
  });
  return {
    sent,
    nudges: () => sent.filter(({ url }) => url === TEST_BINDINGS.HA_NUDGE_URL),
    pushes: () => sent.filter(({ url }) => url.includes('push.apple.com')),
  };
}
