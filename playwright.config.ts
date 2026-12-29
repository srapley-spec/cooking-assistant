import { defineConfig } from '@playwright/test';
import viewports from './tests/browser/viewports.json' with { type: 'json' };

const PORT = 8788;
const BROWSERS = ['chromium', 'webkit'] as const;
const wanted = process.env['BROWSERS']?.split(',') ?? BROWSERS;

export default defineConfig({
  testDir: 'tests/browser',
  outputDir: 'test-results',
  forbidOnly: Boolean(process.env['CI']),
  reporter: 'list',
  // In WebKit a request made under a service worker is not seen by page.route, so it would reach the
  // real Worker. The one test that is about the service worker allows it.
  use: { baseURL: `http://localhost:${PORT}`, serviceWorkers: 'block' },
  projects: BROWSERS.filter((browser) => wanted.includes(browser)).flatMap((browserName) =>
    Object.entries(viewports).map(([size, viewport]) => ({
      name: `${browserName}-${size}`,
      use: { browserName, viewport },
    })),
  ),
  // The real Worker serving the built site, as it is deployed.
  webServer: {
    command: `npx wrangler dev --port ${PORT}`,
    cwd: 'packages/worker',
    port: PORT,
    reuseExistingServer: false,
  },
});
