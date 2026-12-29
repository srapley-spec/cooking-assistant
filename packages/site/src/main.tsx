import { render } from 'preact';
import './styles/index.ts';
import './components/recipe-details.tsx';
import { browserAddress } from './address.ts';
import { createCatalogueLoader } from './catalogue/load-catalogue.ts';
import { openLiveSocket } from './live/live-socket.ts';
import { startServiceWorker } from './offline/offline.ts';
import { createPlatform } from './platform/index.ts';
import { openWhatIsShared } from './share/open-shared.ts';
import { App, createServices } from './start.tsx';

const services = createServices({
  address: browserAddress(window),
  fetch: (path, init) => fetch(path, init),
  openSocket: openLiveSocket,
  loadCatalogue: createCatalogueLoader((path) => fetch(path)),
  storage: localStorage,
  caches: 'caches' in window ? caches : undefined,
  platform: createPlatform(window),
});

const root = document.getElementById('app');
if (!root) throw new Error('index.html has no #app element');
render(<App services={services} />, root);
services.session.handOver();
openWhatIsShared(services.platform, services.address);
void services.platform.ready();
startServiceWorker('serviceWorker' in navigator ? navigator.serviceWorker : undefined);
