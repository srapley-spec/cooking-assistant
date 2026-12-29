/** Joins the screens to whatever they run in: the browser, or a page that stands in for one. */
import type { Address } from './address.ts';
import { ApiClient } from './api/client.ts';
import { SCREENS } from './app.tsx';
import type { Catalogue } from './catalogue/catalogue.ts';
import type { KeyValueStorage } from './live/kept.ts';
import type { LiveSocket } from './live/live-socket.ts';
import { LocalCook } from './live/local-cook.ts';
import { KeptDrafts } from './menu/kept-drafts.ts';
import { createOffline } from './offline/offline.ts';
import type { Platform } from './platform/index.ts';
import { routeAt } from './routes.ts';
import { ServicesContext, type Services } from './services.ts';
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
  const drafts = new KeptDrafts(storage);
  session.token.subscribe((token) => {
    if (token !== null) return;
    local.clear();
    drafts.clear();
  });
  return { ...outside, api, session, local, drafts, offline: createOffline(caches) };
}

/** The screen for the address the services give. */
export function App({ services }: { services: Services }) {
  const Screen = SCREENS[routeAt(services.address.path) ?? 'home'];
  return (
    <ServicesContext.Provider value={services}>
      <Screen />
    </ServicesContext.Provider>
  );
}
