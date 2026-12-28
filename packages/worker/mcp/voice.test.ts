import { exports } from 'cloudflare:workers';
import { beforeEach, expect, test } from 'vitest';
import limits from '../config/limits.json';
import { TEST_BINDINGS } from '../test/bindings.ts';
import { call, fakeOutside, freshStore, ORIGIN, signIn, startCook } from '../test/app.ts';

const CLIENT = 'https://assistant.example.test/client.json';
const CALLBACK = 'https://assistant.example.test/callback';
const VERIFIER = 'invented-verifier-that-is-long-enough-to-be-allowed';
const RESOURCE = `${ORIGIN}/mcp`;

const clientPage = {
  client_id: CLIENT,
  client_name: '<script>alert(1)</script>',
  redirect_uris: [CALLBACK],
  token_endpoint_auth_method: 'none',
  grant_types: ['authorization_code', 'refresh_token'],
  response_types: ['code'],
};

beforeEach(async () => {
  fakeOutside((url) => (url === CLIENT ? Response.json(clientPage) : new Response()));
  await freshStore();
});

const ask = (path: string, init?: RequestInit) =>
  exports.default.fetch(`${ORIGIN}${path}`, { redirect: 'manual', ...init });

async function challenge(): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(VERIFIER));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

async function openPage(redirectUri = CALLBACK) {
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
async function connect(): Promise<string> {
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

async function rpc(token: string, method: string, params: object = {}): Promise<ToolAnswer> {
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
const use = (token: string, name: string, args: object = {}) =>
  rpc(token, 'tools/call', { name, arguments: args });

test('without a sign-in the connector says where to get one', async () => {
  const response = await ask('/mcp', { method: 'POST', body: '{}' });
  expect(response.status).toBe(401);
  expect(response.headers.get('www-authenticate')).toContain('resource_metadata=');
  const resource = await ask('/.well-known/oauth-protected-resource/mcp');
  expect(await resource.json()).toMatchObject({ resource: RESOURCE, scopes_supported: ['cook'] });
  const server = await (await ask('/.well-known/oauth-authorization-server')).json<object>();
  expect(server).toMatchObject({
    client_id_metadata_document_supported: true,
    code_challenge_methods_supported: ['S256'],
  });
  expect(server).not.toHaveProperty('registration_endpoint');
});

test('the page shows where access goes, trusts nothing it was told, and cannot be framed', async () => {
  const { response, html } = await openPage();
  expect(response.status).toBe(200);
  expect(html).toContain('assistant.example.test');
  expect(html).not.toContain('<script>');
  expect(response.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
});

test('an address the assistant did not register is never redirected to', async () => {
  const { response } = await openPage('https://thief.example.test/callback');
  expect(response.status).toBe(400);
  expect(response.headers.get('location')).toBeNull();
});

test('a wrong code gives nothing, and counts towards the one shared limit', async () => {
  const { answer } = await openPage();
  for (let n = 0; n < limits.codeAttempts.perAddress.max; n += 1) {
    expect((await answer({ code: 'wrong' })).status).toBe(403);
  }
  expect((await answer({ code: TEST_BINDINGS.HOUSEHOLD_CODE })).status).toBe(429);
  const signInToo = await call('POST', '/devices', {
    body: { code: TEST_BINDINGS.HOUSEHOLD_CODE, name: 'Phone' },
  });
  expect(signInToo.status).toBe(429);
});

test.each(['shared', 'stranger', ''])('it is not let in as "%s"', async (person) => {
  const { answer } = await openPage();
  const refused = await answer({ person, code: TEST_BINDINGS.HOUSEHOLD_CODE });
  expect(refused.status).toBe(403);
  expect(refused.headers.get('location')).toBeNull();
});

test('saying no sends the person back with no access', async () => {
  const { answer } = await openPage();
  const refused = await answer({ decision: 'deny' });
  const back = new URL(refused.headers.get('location') ?? '');
  expect(back.searchParams.get('error')).toBe('access_denied');
  expect(back.searchParams.has('code')).toBe(false);
});

test('it offers only the tools it should', async () => {
  const token = await connect();
  const { result } = await rpc(token, 'tools/list');
  expect(result.tools?.map(({ name }) => name).sort()).toEqual(['get_cook_state', 'start_timer']);
});

test('a timer started by voice is on every screen, marked, and can be undone', async () => {
  const token = await connect();
  const client = await startCook('away');
  const started = await use(token, 'start_timer', { text: 'Take the peas off', minutes: 10 });
  expect(started.result.isError).toBeFalsy();
  const state = await client.state();
  const timer = state.steps.find(({ text }) => text === 'Take the peas off');
  expect(timer).toMatchObject({ changedBy: 'assistant', status: 'under-way' });
  expect(state.changes).toMatchObject([{ stepId: timer?.id }]);

  const seen = await use(token, 'get_cook_state');
  const [words, data] = seen.result.content ?? [];
  expect(words?.text).toContain('Under way: Take the peas off, ends in 10 minutes.');
  expect({ ...JSON.parse(data?.text ?? ''), now: state.now }).toEqual(state);

  const undone = await client.post(`/undo/${timer?.changeId ?? ''}`);
  expect(await undone.json()).toMatchObject({ changes: [] });
  expect((await client.state()).steps.some(({ id }) => id === timer?.id)).toBe(false);
});

test('a timer started by voice stays when it is confirmed', async () => {
  const token = await connect();
  const client = await startCook('away');
  await use(token, 'start_timer', { text: 'Take the peas off', minutes: 10 });
  const [change] = (await client.state()).changes;
  await client.post(`/confirm/${change?.id ?? ''}`);
  const state = await client.state();
  expect(state.changes).toEqual([]);
  expect(state.steps.find(({ id }) => id === change?.stepId)).not.toHaveProperty('changedBy');
});

test('bad arguments and an empty kitchen are explained, not thrown', async () => {
  const token = await connect();
  const nothing = await use(token, 'get_cook_state');
  expect(nothing.result.content?.[0]?.text).toContain('Nothing is being cooked');
  const bad = await use(token, 'start_timer', { text: 'x', minutes: -1 });
  expect(bad.result.isError).toBe(true);
});

test('a voice sign-in opens no endpoint of the app, and a device cannot use the connector', async () => {
  const token = await connect();
  expect((await call('GET', '/devices', { token })).status).toBe(401);
  const device = await signIn();
  const response = await ask('/mcp', {
    method: 'POST',
    headers: { Authorization: `Bearer ${device.token}` },
    body: '{}',
  });
  expect(response.status).toBe(401);
});

test('a connected assistant can be seen and shut out from the app', async () => {
  const token = await connect();
  const device = await signIn();
  const listed = await call('GET', '/connectors', { token: device.token });
  const { connectors } = await listed.json<{ connectors: { id: string; person: string }[] }>();
  const mine = connectors.at(-1);
  expect(mine?.person).toBe('sam');
  for (const { id } of connectors) {
    const removed = await call('DELETE', `/connectors/${id}`, { token: device.token });
    expect(removed.status).toBe(204);
  }
  const response = await ask('/mcp', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: '{}',
  });
  expect(response.status).toBe(401);
});
