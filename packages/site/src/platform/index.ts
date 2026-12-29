import { BridgeClient, findBridgePort, type BridgeHost } from './bridge.ts';
import { createBrowserPlatform, type BrowserHost } from './browser.ts';
import { createNativePlatform } from './native.ts';
import type { Platform } from './types.ts';

export * from './types.ts';

/** Inside the Swift frame the bridge is present; everywhere else the browser does what it can. */
export function createPlatform(host: BridgeHost & BrowserHost): Platform {
  const browser = createBrowserPlatform(host);
  const port = findBridgePort(host);
  return port ? createNativePlatform(new BridgeClient(host, port), browser) : browser;
}
