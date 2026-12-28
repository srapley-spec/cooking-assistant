/** The real Worker, running inside a page with everything around it made up. */
import type { Database } from 'sql.js';
import openSqlite from 'sql.js/dist/sql-asm.js';
import { knownCook } from '../../worker/api/cooks.ts';
import { handleApi } from '../../worker/api/router.ts';
import type { Env } from '../../worker/env.ts';
import { TEST_BINDINGS } from '../../worker/test/bindings.ts';
import { FakeGitHub } from '../../worker/test/fake-github.ts';
import { cookObjects } from './cooks.ts';
import { asD1 } from './database.ts';
import { becomeWorker, socketFrom } from './platform.ts';
import type { SocketEnd } from './sockets.ts';

const ORIGIN = TEST_BINDINGS.PUBLIC_ORIGIN;
const migrations = import.meta.glob<string>('../../worker/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export interface Server {
  fetch: (path: string, init: RequestInit) => Promise<Response>;
  /** Opens a cook's live connection, from the address the site would use. */
  connect: (path: string) => Promise<SocketEnd>;
  /** Made up, and good only in this page. */
  codes: { household: string; house: string };
}

function emptyStore(store: Database): Database {
  store.run('PRAGMA foreign_keys = ON');
  for (const [, sql] of Object.entries(migrations).sort()) store.exec(sql);
  return store;
}

export async function startServer(): Promise<Server> {
  const [sqlite, github] = await Promise.all([openSqlite(), FakeGitHub.with()]);
  const create = () => new sqlite.Database();
  becomeWorker(async (request) => (await github.answer(request)) ?? new Response());

  const env = { ...TEST_BINDINGS, DB: asD1(emptyStore(create())) } as unknown as Env;
  env.COOKS = cookObjects(create, env);

  return {
    fetch: (path, init) => handleApi(new Request(`${ORIGIN}${path}`, init), env),
    async connect(path) {
      const url = new URL(path, ORIGIN);
      const cook = await knownCook(env, decodeURIComponent(url.pathname.split('/').at(-2) ?? ''));
      return socketFrom(await cook.fetch(new Request(url))) as SocketEnd;
    },
    codes: { household: TEST_BINDINGS.HOUSEHOLD_CODE, house: TEST_BINDINGS.HA_INGEST_SECRET },
  };
}
