import type { PlatformInfo } from '../platform/index.ts';

const APP_NAMES: Record<Exclude<PlatformInfo['device'], 'browser'>, string> = {
  phone: 'iPhone',
  pad: 'iPad',
};
/** What a browser calls the device it runs on. An iPad's browser says that it is a Mac. */
const BROWSER_NAMES: [RegExp, string][] = [
  [/iPhone/, 'iPhone, in the browser'],
  [/iPad/, 'iPad, in the browser'],
  [/Macintosh/, 'Mac or iPad, in the browser'],
];

/** A name to tell a device by in the list of them, for a person who gave none. */
export const deviceName = (device: PlatformInfo['device'], userAgent: string): string =>
  device === 'browser'
    ? (BROWSER_NAMES.find(([says]) => says.test(userAgent))?.[1] ?? 'Browser')
    : APP_NAMES[device];
