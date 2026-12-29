import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import site from '../site.config.json' with { type: 'json' };

const APP_SETTINGS = new URL('../../../app/Config/Shared.xcconfig', import.meta.url);

test('the site and the iPhone app go by the same name', () => {
  const [, appName] = /^APP_DISPLAY_NAME = (.+)$/m.exec(readFileSync(APP_SETTINGS, 'utf8')) ?? [];
  expect(appName).toBe(site.name);
});
