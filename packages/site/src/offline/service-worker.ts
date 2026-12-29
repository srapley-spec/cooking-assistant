/** Lets the site open with no signal. Built to /sw.js by build/offline-plugin.ts. */
import { answer, policyFor, type Kept } from './answer.ts';
import { RECIPE_CACHE } from './recipe-cache.ts';

/** The little of a service worker's own world that this uses; the page's types do not have it. */
interface Extendable extends Event {
  waitUntil(work: Promise<unknown>): void;
}
interface FetchLike extends Extendable {
  request: Request;
  respondWith(response: Promise<Response>): void;
}
interface WorkerScope {
  addEventListener(name: 'install' | 'activate', listener: (event: Extendable) => void): void;
  addEventListener(name: 'fetch', listener: (event: FetchLike) => void): void;
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
}

declare const __SITE_FILES__: string[];
declare const __SITE_VERSION__: string;

const scope = self as unknown as WorkerScope;
const FILES = `files-${__SITE_VERSION__}`;
const CURRENT = [FILES, RECIPE_CACHE];
/** Nobody should wait longer than this, mid-cook, for a page the device already has. */
const PATIENCE_MS = 3_000;

/** Looks in every cache: the site's own files, and the recipes of the cook in progress. */
const kept: Kept = { match: (path) => caches.match(path) };

async function install(): Promise<void> {
  await (await caches.open(FILES)).addAll(__SITE_FILES__);
  await scope.skipWaiting();
}

async function removeOld(): Promise<void> {
  const names = await caches.keys();
  await Promise.all(
    names.filter((name) => !CURRENT.includes(name)).map((name) => caches.delete(name)),
  );
  await scope.clients.claim();
}

scope.addEventListener('install', (event) => event.waitUntil(install()));
scope.addEventListener('activate', (event) => event.waitUntil(removeOld()));
scope.addEventListener('fetch', (event) => {
  const { origin, pathname } = new URL(event.request.url);
  if (origin !== location.origin) return;
  const policy = policyFor(event.request.method, pathname);
  if (policy === 'network-only') return;
  const wait = () => new Promise<void>((done) => setTimeout(done, PATIENCE_MS));
  event.respondWith(answer(policy, pathname, { kept, wait, ask: () => fetch(event.request) }));
});
