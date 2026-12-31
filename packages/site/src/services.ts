import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { Address } from './address.ts';
import type { ApiClient } from './api/client.ts';
import type { LocalCook } from './live/local-cook.ts';
import type { Catalogue } from './catalogue/catalogue.ts';
import type { Kept } from './live/kept.ts';
import type { LiveSocket } from './live/live-socket.ts';
import type { KeptDrafts } from './menu/kept-drafts.ts';
import type { KeptMenus } from './menu/kept-menus.ts';
import type { Talk } from './new-recipe/kept-talk.ts';
import type { Offline } from './offline/offline.ts';
import type { Platform } from './platform/index.ts';
import type { Session } from './session/session.ts';
import type { Store } from './store.ts';

/** Everything outside the page that a screen's hooks may use. Made once, in main.tsx. */
export interface Services {
  api: ApiClient;
  /** The recipes and menus. Safe to call from every screen: it is fetched once. */
  loadCatalogue: () => Promise<Catalogue>;
  address: Address;
  /** Something this device remembers between visits, such as how a list was last shown. */
  keep: <T>(key: string) => Kept<T>;
  session: Session;
  local: LocalCook;
  /** What was chosen for a meal and not saved yet. */
  drafts: KeptDrafts;
  /** Menus being made or changed, and not saved yet. */
  menus: KeptMenus;
  /** The talk about what to cook, until the tab is closed. */
  talk: Kept<Talk>;
  offline: Offline;
  platform: Platform;
  openSocket: (path: string) => LiveSocket;
}

export const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('No services: draw this inside ServicesContext');
  return services;
}

export function useStore<T>(store: Store<T>): T {
  const [value, setValue] = useState(store.value);
  useEffect(() => {
    setValue(() => store.value);
    return store.subscribe((next) => setValue(() => next));
  }, [store]);
  return value;
}

/** This device's clock, ticking. */
export function useDeviceClock(everyMs = 1_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
