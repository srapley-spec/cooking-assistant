/** An invented voice assistant that signs in for real and uses the connector's tools. */
import { exports } from 'cloudflare:workers';
import { expect } from 'vitest';
import { ORIGIN } from './app.ts';
import { TEST_BINDINGS } from './bindings.ts';

export const CLIENT = 'https://assistant.example.test/client.json';
const CALLBACK = 'https://assistant.example.test/callback';
const VERIFIER = 'invented-verifier-that-is-long-enough-to-be-allowed';
export const RESOURCE = `${ORIGIN}/mcp`;

const clientPage = {
  client_id: CLIENT,
  client_name: '<script>alert(1)</script>',
  redirect_uris: [CALLBACK],
  token_endpoint_auth_method: 'none',
  grant_types: ['authorization_code', 'refresh_token'],
  response_types: ['code'],
};

export const ask = (path: string, init?: RequestInit) =>
  exports.default.fetch(`${ORIGIN}${path}`, { redirect: 'manual', ...init });

async function challenge(): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(VERIFIER));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

export async function openPage(redirectUri = CALLBACK) {
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT,
    redirect_uri: redirectUri,
    scope: 'cook offline_access',
    state: 'xyz',
    code_challenge: await challenge(),
    code_challenge_method: 'S256',
    resource: RESOURCE,
  }).toString();
  const response = await ask(`/authorize?${query}`);
  const html = await response.text();
  const cookie = (response.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const handle = /name="handle" value="([^"]+)"/.exec(html)?.[1] ?? '';
  const answer = (fields: Record<string, string>) =>
    ask(`/authorize?${query}`, {
      method: 'POST',
      headers: { Cookie: cookie, Origin: ORIGIN },
      body: new URLSearchParams({ handle, decision: 'allow', person: 'sam', ...fields }),
    });
  return { response, html, answer };
}

/** Goes through the whole sign-in and answers with the token. */
export async function connect(): Promise<string> {
  const { answer } = await openPage();
  const allowed = await answer({ code: TEST_BINDINGS.HOUSEHOLD_CODE });
  expect(allowed.status).toBe(302);
  const back = new URL(allowed.headers.get('location') ?? '');
  expect(back.searchParams.get('state')).toBe('xyz');
  const response = await ask('/oauth/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: CLIENT,
      redirect_uri: CALLBACK,
      code: back.searchParams.get('code') ?? '',
      code_verifier: VERIFIER,
      resource: RESOURCE,
    }),
  });
  expect(response.status).toBe(200);
  return (await response.json<{ access_token: string }>()).access_token;
}

interface ToolAnswer {
  result: { tools?: { name: string }[]; isError?: boolean; content?: { text: string }[] };
}

export async function rpc(token: string, method: string, params: object = {}): Promise<ToolAnswer> {
  const response = await ask('/mcp', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': '2025-11-25',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  expect(response.status).toBe(200);
  const text = await response.text();
  return JSON.parse(/^data: (.*)$/m.exec(text)?.[1] ?? text) as ToolAnswer;
}
export const use = (token: string, name: string, args: object = {}) =>
  rpc(token, 'tools/call', { name, arguments: args });

/** Answers for the assistant's own page, which says who it is. */
export const assistantsPage = ({ url }: { url: string }): Response =>
  url === CLIENT ? Response.json(clientPage) : new Response();

/** One part of an answer: the words first, then the data. */
export const wordsOf = ({ result }: ToolAnswer, part = 0): string =>
  result.content?.[part]?.text ?? '';
