import { render } from 'preact';
import './styles/index.ts';
import './components/recipe-details.tsx';
import { browserServices } from './browser-services.ts';
import { startServiceWorker } from './offline/offline.ts';
import { openWhatIsShared } from './share/open-shared.ts';
import { App } from './start.tsx';

const services = browserServices();

const root = document.getElementById('app');
if (!root) throw new Error('index.html has no #app element');
render(<App services={services} />, root);
services.session.handOver();
openWhatIsShared(services.platform, services.address);
void services.platform.ready();
startServiceWorker('serviceWorker' in navigator ? navigator.serviceWorker : undefined);
