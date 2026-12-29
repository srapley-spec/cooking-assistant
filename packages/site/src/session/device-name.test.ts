import { expect, test } from 'vitest';
import { deviceName } from './device-name.ts';

test.each([
  ['phone', 'anything', 'iPhone'],
  ['pad', 'anything', 'iPad'],
  ['browser', 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', 'iPhone, in the browser'],
  ['browser', 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', 'Mac or iPad, in the browser'],
  ['browser', 'something else', 'Browser'],
] as const)('a %s that says "%s" is called %s', (device, userAgent, name) => {
  expect(deviceName(device, userAgent)).toBe(name);
});
