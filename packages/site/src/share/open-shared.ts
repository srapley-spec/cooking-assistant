import type { Address } from '../address.ts';
import type { Platform } from '../platform/index.ts';
import { ROUTES, routeAt, type RouteName } from '../routes.ts';

/**
 * Where nothing can be half done. Anywhere else, such as a draft being corrected or a cook, what was
 * shared waits: the app says so again on every page.
 */
const LEAVES: (RouteName | undefined)[] = ['home', 'recipes'];

/** Goes to Add a recipe when something has been shared with the app, from a page that can be left. */
export function openWhatIsShared(platform: Pick<Platform, 'on'>, address: Address): void {
  platform.on('share.received', () => {
    if (LEAVES.includes(routeAt(address.path))) address.go(ROUTES.add);
  });
}
