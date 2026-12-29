/** The site's services, joined to a real browser. For any page the site serves. */
import { browserAddress } from './address.ts';
import { createCatalogueLoader } from './catalogue/load-catalogue.ts';
import { openLiveSocket } from './live/live-socket.ts';
import { createPlatform } from './platform/index.ts';
import { forgetTalk } from './new-recipe/kept-talk.ts';
import type { Services } from './services.ts';
import { createServices } from './create-services.ts';

export function browserServices(): Services {
  const services = createServices({
    address: browserAddress(window),
    fetch: (path, init) => fetch(path, init),
    openSocket: openLiveSocket,
    loadCatalogue: createCatalogueLoader((path) => fetch(path)),
    storage: localStorage,
    caches: 'caches' in window ? caches : undefined,
    platform: createPlatform(window),
  });
  services.session.token.subscribe((token) => {
    if (token === null) forgetTalk(sessionStorage);
  });
  return services;
}
