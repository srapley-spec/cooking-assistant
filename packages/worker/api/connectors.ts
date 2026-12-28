/** The assistants people have let in, so that any of them can be shut out again. */
import { connectorApi } from '../mcp/index.ts';
import { ApiError } from './api-error.ts';
import { json, noContent } from './respond.ts';
import { route } from './route.ts';
import { PEOPLE } from './shapes.ts';
import type { Env } from '../env.ts';

async function connectors(env: Env) {
  const oauth = connectorApi(env);
  const lists = await Promise.all(PEOPLE.map((person) => oauth.listUserGrants(person)));
  return lists.flatMap(({ items }) =>
    items.map(({ id, userId, clientId, createdAt }) => ({
      id,
      person: userId,
      client: clientId,
      connectedAt: new Date(createdAt * 1000).toISOString(),
    })),
  );
}

export const connectorRoutes = [
  route({
    method: 'GET',
    path: '/connectors',
    access: 'device',
    handle: async ({ env }) => json({ connectors: await connectors(env) }),
  }),
  route({
    method: 'DELETE',
    path: '/connectors/:id',
    access: 'device',
    async handle({ env, param }) {
      const found = (await connectors(env)).find(({ id }) => id === param('id'));
      if (!found) throw new ApiError('not-found', 'No such assistant is connected.');
      await connectorApi(env).revokeGrant(found.id, found.person);
      return noContent();
    },
  }),
];
