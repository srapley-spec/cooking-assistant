import catalogue from 'virtual:catalogue';
import { startServer } from '#server';
import { render } from 'preact';
import type { SignedIn } from '../../site/src/api/client.ts';
import { createPlatform } from '../../site/src/platform/index.ts';
import { ROUTES } from '../../site/src/routes.ts';
import { createServices } from '../../site/src/start.tsx';
import '../../site/src/styles/index.ts';
import invented from '../invented.json' with { type: 'json' };
import { followLinks, pageAddress } from './address.ts';
import { dayFromNow } from './dates.ts';
import { runHouse } from './house.ts';
import { moveIn } from './household.ts';
import { openSocketTo } from './live-socket.ts';
import { memoryStorage } from './memory.ts';
import { Preview } from './preview.tsx';
import { asker } from './requests.ts';

/** So that the last cook is one the household has just had. */
const recent = {
  ...catalogue,
  cooks: catalogue.cooks.map((cook) => ({ ...cook, date: dayFromNow(-invented.lastCookDaysAgo) })),
};

const server = await startServer();
const { token } = await asker(server)<SignedIn>('POST', '/devices', {
  code: server.codes.household,
  name: invented.deviceName,
});
const device = asker(server, token);
await moveIn(device);
runHouse(device, asker(server, server.codes.house));

const address = pageAddress(window, ROUTES.home);
const services = createServices({
  address,
  fetch: server.fetch,
  openSocket: openSocketTo(server),
  loadCatalogue: () => Promise.resolve(recent),
  storage: memoryStorage(),
  caches: undefined,
  platform: createPlatform(window),
});
services.session.start(token);
followLinks(document, address);

const root = document.getElementById('app');
if (!root) throw new Error('index.html has no #app element');
root.replaceChildren();
render(<Preview services={services} address={address} catalogue={recent} />, root);
