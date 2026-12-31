/** Makes the services from whatever the page runs in: the browser, or one that stands in for it. */
import type { Address } from './address.ts';
import { ApiClient } from './api/client.ts';
import type { Catalogue } from './catalogue/catalogue.ts';
import { withSavedSince } from './catalogue/load-catalogue.ts';
import { Kept, type KeyValueStorage } from './live/kept.ts';
import type { LiveSocket } from './live/live-socket.ts';
import { LocalCook } from './live/local-cook.ts';
import { KeptDrafts } from './menu/kept-drafts.ts';
import { KeptMenus } from './menu/kept-menus.ts';
import { keptTalk } from './new-recipe/kept-talk.ts';
import { createOffline } from './offline/offline.ts';
import type { Platform } from './platform/index.ts';
import type { Services } from './services.ts';
import { Session } from './session/session.ts';

export interface Surroundings {
  address: Address;
  /** Sends a request to the Worker. */
  fetch: ConstructorParameters<typeof ApiClient>[0];
  openSocket: (path: string) => LiveSocket;
  /** The catalogue as the build wrote it. What has been saved since is added to it. */
  loadCatalogue: () => Promise<Catalogue>;
  storage: KeyValueStorage;
  /** Forgotten when the tab is closed. */
  tabStorage: KeyValueStorage;
  /** Undefined where nothing can be kept for reading with no signal. */
  caches: CacheStorage | undefined;
  platform: Platform;
}

export function createServices(around: Surroundings): Services {
  const { fetch, storage, tabStorage, caches, ...outside } = around;
  const session = new Session(storage, outside.platform);
  const api = new ApiClient(fetch, session);
  const local = new LocalCook(storage, api);
  const drafts = new KeptDrafts(storage);
  const menus = new KeptMenus(storage);
  const talk = keptTalk(tabStorage);
  session.token.subscribe((token) => {
    if (token !== null) return;
    local.clear();
    drafts.clear();
    menus.clear();
    talk.clear();
  });
  const loadCatalogue = withSavedSince(outside.loadCatalogue, () => api.storedNow());
  return {
    ...outside,
    loadCatalogue,
    api,
    session,
    local,
    drafts,
    menus,
    talk,
    offline: createOffline(caches),
    keep: (key) => new Kept(storage, key),
  };
}
