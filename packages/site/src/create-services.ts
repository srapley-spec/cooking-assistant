/** Makes the services from whatever the page runs in: the browser, or one that stands in for it. */
import type { Address } from './address.ts';
import { ApiClient } from './api/client.ts';
import type { Catalogue } from './catalogue/catalogue.ts';
import type { KeyValueStorage } from './live/kept.ts';
import type { LiveSocket } from './live/live-socket.ts';
import { LocalCook } from './live/local-cook.ts';
import { createOffline } from './offline/offline.ts';
import type { Platform } from './platform/index.ts';
import type { Services } from './services.ts';
import { Session } from './session/session.ts';

export interface Surroundings {
  address: Address;
  /** Sends a request to the Worker. */
  fetch: ConstructorParameters<typeof ApiClient>[0];
  openSocket: (path: string) => LiveSocket;
  loadCatalogue: () => Promise<Catalogue>;
  storage: KeyValueStorage;
  /** Undefined where nothing can be kept for reading with no signal. */
  caches: CacheStorage | undefined;
  platform: Platform;
}

export function createServices({ fetch, storage, caches, ...outside }: Surroundings): Services {
  const session = new Session(storage, outside.platform);
  const api = new ApiClient(fetch, session);
  const local = new LocalCook(storage, api);
  session.token.subscribe((token) => {
    if (token === null) local.clear();
  });
  return { ...outside, api, session, local, offline: createOffline(caches) };
}
