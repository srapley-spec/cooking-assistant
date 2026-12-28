import { render } from 'preact';
import 'virtual:tokens.css';
import './styles/layout.css';
import './styles/base.css';
import { browserAddress } from './address.ts';
import { ApiClient } from './api/client.ts';
import { SCREENS } from './app.tsx';
import { createCatalogueLoader } from './catalogue/load-catalogue.ts';
import './components/recipe-details.tsx';
import { openLiveSocket } from './live/live-socket.ts';
import { createPlatform } from './platform/index.ts';
import { routeAt } from './routes.ts';
import { ServicesContext, type Services } from './services.ts';
import { Session } from './session/session.ts';

const platform = createPlatform(window);
const session = new Session(localStorage, platform);
const address = browserAddress(window);
const services: Services = {
  api: new ApiClient((path, init) => fetch(path, init), session),
  loadCatalogue: createCatalogueLoader((path) => fetch(path)),
  address,
  session,
  platform,
  openSocket: openLiveSocket,
};

const root = document.getElementById('app');
if (!root) throw new Error('index.html has no #app element');
const Screen = SCREENS[routeAt(address.path) ?? 'home'];
render(
  <ServicesContext.Provider value={services}>
    <Screen />
  </ServicesContext.Provider>,
  root,
);
session.handOver();
void platform.ready();
