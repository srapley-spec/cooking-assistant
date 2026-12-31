/** Requests that make or change a menu. */
import type { Menu } from '@cooking-assistant/core';
import type { StoredNow } from '../catalogue/catalogue.ts';
import { COMMIT_LIMIT_MS } from './assistant.ts';
import type { ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;

/** What is stored at this moment, or a failure: never what the site was built with. */
export const storedMenus = (api: Asker) => api.ask<StoredNow>('GET', '/library');

/** The menu as it is stored at this moment. */
export async function menuNow(api: Asker, id: string): Promise<Menu | undefined> {
  const { menus } = await api.ask<StoredNow>('GET', '/library', undefined, COMMIT_LIMIT_MS);
  return menus[id];
}

export const addMenu = (api: Asker, menu: Menu) =>
  api.ask<unknown>('POST', '/menus', menu, COMMIT_LIMIT_MS);

export const changeMenu = (api: Asker, menu: Menu) =>
  api.ask<unknown>('PUT', `/menus/${encodeURIComponent(menu.id)}`, menu, COMMIT_LIMIT_MS);
