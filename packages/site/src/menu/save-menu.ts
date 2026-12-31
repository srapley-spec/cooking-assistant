import type { Menu } from '@cooking-assistant/core';
import { ApiFailure, type ApiClient } from '../api/client.ts';
import { addMenu, changeMenu, menuNow } from '../api/menus.ts';
import { isSameMenu } from './edit-menu.ts';

/**
 * Saves a menu over the one it was made from: null for a new one. The whole menu is sent, so it is
 * first compared with what is stored, or somebody else's newer change would be lost. If it is
 * stored already, an earlier try got through and nobody heard, and there is nothing to do.
 */
export async function saveMenu(
  api: Pick<ApiClient, 'ask'>,
  menu: Menu,
  was: Menu | null,
): Promise<void> {
  const stored = await menuNow(api, menu.id);
  if (isSameMenu(stored, menu)) return;
  if (!isSameMenu(stored, was)) {
    throw new ApiFailure('conflict', `The menu ${menu.id} is not as it was.`);
  }
  await (was ? changeMenu : addMenu)(api, menu);
}
