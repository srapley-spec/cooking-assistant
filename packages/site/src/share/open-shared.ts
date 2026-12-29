import type { Address } from '../address.ts';
import type { Platform } from '../platform/index.ts';
import { ROUTES, routeAt, type RouteName } from '../routes.ts';

/** Add takes what was shared itself. A cook in progress is never left for it: it waits. */
const STAYS: (RouteName | undefined)[] = ['add', 'cook', 'now'];

/** Goes to Add a recipe when something has been shared with the app, from whichever page is open. */
export function openWhatIsShared(platform: Pick<Platform, 'on'>, address: Address): void {
  platform.on('share.received', () => {
    if (!STAYS.includes(routeAt(address.path))) address.go(ROUTES.add);
  });
}
