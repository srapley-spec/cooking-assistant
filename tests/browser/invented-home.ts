/** A household with something of everything, answered from the recorded contracts. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { categories, cook, plan } from '../fixtures/index.ts';

/** The day before the example plan, and a winter one. */
export const TODAY = new Date('2031-01-04T10:00:00Z');

interface Recorded {
  responses: { ok: { body: object } };
}

const recorded = (name: string): object => {
  const file = new URL(`../contracts/i2/${name}.json`, import.meta.url);
  return (JSON.parse(readFileSync(file, 'utf8')) as Recorded).responses.ok.body;
};

const ANSWERS: Record<string, object> = {
  '/devices/me': recorded('devices-me-read'),
  '/plans': { v: 1, plans: [{ revision: 1, plan, coming: { ids: [], others: 6 } }] },
  '/drafts': recorded('drafts-list'),
  '/proposals': recorded('proposals-list'),
  '/hearts': recorded('hearts-list-with-people'),
  // Nothing saved since the site was built.
  '/library': { v: 1, recipes: {}, menus: {} },
  '/cooks/unpublished': recorded('cooks-unpublished'),
};

/** Read from the build, because fetching it through the page can outlive a test that has ended. */
const builtCatalogue = (): object => {
  const file = new URL('../../packages/site/dist/data/catalogue.json', import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8')) as object;
};

/** The lists a recipe is filed under, which the site is otherwise built without. */
export const inventCategories = (page: Page): Promise<unknown> =>
  page.route('**/data/catalogue.json', (route) =>
    route.fulfill({ json: { ...builtCatalogue(), categories } }),
  );

export interface InventedHousehold {
  cooking: boolean;
  /** The device is one person's, who has chosen a face. */
  face: boolean;
  /** Paths that answer with a failure. */
  broken: string[];
}

export async function inventHousehold(page: Page, signedIn = true): Promise<InventedHousehold> {
  const household: InventedHousehold = { cooking: false, face: false, broken: [] };
  await page.clock.setFixedTime(TODAY);
  if (signedIn) {
    await page.addInitScript(() => localStorage.setItem('device-token', 'example-token'));
  }
  await inventCategories(page);
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    if (household.broken.includes(path)) return route.abort();
    if (path === '/cooks/active') {
      return route.fulfill(household.cooking ? { json: { v: 1, id: cook.id } } : { status: 204 });
    }
    if (path === '/devices/me' && household.face) {
      return route.fulfill({ json: recorded('devices-me-with-face') });
    }
    return route.fulfill({ json: ANSWERS[path] });
  });
  return household;
}
