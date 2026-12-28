/** Runs each cook's object inside the page, with its own storage, alarm and connections. */
import type { Database } from 'sql.js';
import type { Env } from '../../worker/env.ts';
import { CookObject } from '../../worker/live/cook-object.ts';
import { asSqlStorage } from './database.ts';
import type { SocketEnd } from './sockets.ts';

/** The longest wait a browser's timer can hold. The cook looks again then, which does no harm. */
const LONGEST_WAIT_MS = 2 ** 31 - 1;

function values() {
  const held = new Map<string, unknown>();
  return {
    get: (key: string) => structuredClone(held.get(key)),
    put: (key: string, value: unknown) => void held.set(key, structuredClone(value)),
    delete: (keys: string | string[]) => [keys].flat().forEach((key) => held.delete(key)),
    list: ({ prefix }: { prefix: string }) =>
      new Map([...held].filter(([key]) => key.startsWith(prefix))),
  };
}

function alarm(wake: () => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    setAlarm(at: number) {
      clearTimeout(timer);
      const wait = Math.max(at - Date.now(), 0);
      timer = setTimeout(wake, Math.min(wait, LONGEST_WAIT_MS));
    },
    deleteAlarm: () => clearTimeout(timer),
  };
}

function connections() {
  const held: { socket: SocketEnd; tags: string[] }[] = [];
  const isWanted = (tags: string[], tag?: string) => tag === undefined || tags.includes(tag);
  return {
    acceptWebSocket: (socket: SocketEnd, tags: string[]) => void held.push({ socket, tags }),
    getWebSockets: (tag?: string) =>
      held
        .filter(({ socket, tags }) => socket.isOpen && isWanted(tags, tag))
        .map(({ socket }) => socket),
  };
}

function createCook(database: Database, env: Env): CookObject {
  const kv = values();
  const storage = {
    ...{ ...kv, kv, sql: asSqlStorage(database) },
    ...alarm(() => void cook.alarm()),
    transaction: <T>(work: (storage: typeof kv) => T): T => work(kv),
  };
  const waitUntil = (work: Promise<unknown>) => void work.catch(console.error);
  const state = { storage, waitUntil, ...connections() };
  const cook = new CookObject(state as unknown as DurableObjectState, env);
  return cook;
}

export function cookObjects(openDatabase: () => Database, env: Env): Env['COOKS'] {
  const cooks = new Map<string, CookObject>();
  const namespace = {
    idFromName: (name: string) => name,
    get(name: string) {
      const cook = cooks.get(name) ?? createCook(openDatabase(), env);
      cooks.set(name, cook);
      return cook;
    },
  };
  return namespace as unknown as Env['COOKS'];
}
