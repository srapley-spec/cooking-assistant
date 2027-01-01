/** A screen that watches a cook over the live connection, for tests. */
import type { CookState } from '@cooking-assistant/core';
import { expect } from 'vitest';
import { call, type Client } from './app.ts';

export interface Page {
  socket: WebSocket;
  states: (CookState & { type: string })[];
  closed: Promise<number>;
}

export async function ticketFor(client: Client): Promise<string> {
  const response = await client.post('/ticket');
  return (await response.json<{ ticket: string }>()).ticket;
}

export async function openPage(client: Client, ticket: string): Promise<Page> {
  const response = await call('GET', `/cooks/${client.cook}/live?ticket=${ticket}`, {
    headers: { Upgrade: 'websocket' },
  });
  expect(response.status).toBe(101);
  const socket = response.webSocket;
  if (!socket) throw new Error('No connection');
  const states: Page['states'] = [];
  socket.addEventListener('message', ({ data }) => {
    states.push(JSON.parse(data as string) as Page['states'][number]);
  });
  const closed = new Promise<number>((resolve) => {
    socket.addEventListener('close', ({ code }) => resolve(code));
  });
  socket.accept();
  return { socket, states, closed };
}

export const watch = async (client: Client): Promise<Page> =>
  openPage(client, await ticketFor(client));
