import { render } from 'preact';
import 'virtual:tokens.css';
import './styles/layout.css';
import './styles/base.css';
import { ApiClient } from './api/client.ts';
import { SCREENS } from './app.tsx';
import { createCatalogueLoader } from './catalogue/load-catalogue.ts';
import './components/recipe-details.tsx';
import { LocalCook } from './live/local-cook.ts';
import { openLiveSocket } from './live/live-socket.ts';
import { createOffline, startServiceWorker } from './offline/offline.ts';
import { createPlatform } from './platform/index.ts';
import { routeAt } from './routes.ts';
import { ServicesContext, type Services } from './services.ts';
import { Session } from './session/session.ts';

const platform = createPlatform(window);
const session = new Session(localStorage, platform);
const api = new ApiClient((path, init) => fetch(path, init), session);
const local = new LocalCook(localStorage, api);
session.token.subscribe((token) => {
  if (token === null) local.clear();
});
const services: Services = {
  api,
  local,
  offline: createOffline('caches' in window ? caches : undefined),
  loadCatalogue: createCatalogueLoader((path) => fetch(path)),
  session,
  platform,
  openSocket: openLiveSocket,
};

const root = document.getElementById('app');
if (!root) throw new Error('index.html has no #app element');
const Screen = SCREENS[routeAt(location.pathname) ?? 'home'];
render(
  <ServicesContext.Provider value={services}>
    <Screen />
  </ServicesContext.Provider>,
  root,
);
session.handOver();
void platform.ready();
startServiceWorker('serviceWorker' in navigator ? navigator.serviceWorker : undefined);
