/** What becomes of changes kept on this device when their menu is opened again. */
import type { Menu } from '@cooking-assistant/core';
import { isSameMenu, toMenu, type MenuEdit } from './edit-menu.ts';
import type { KeptMenu } from './kept-menus.ts';

export interface Resumed {
  /** The changes to go on with, or null when there are none that can be. */
  edit: MenuEdit | null;
  notice: string | null;
}

const KEPT = 'These are your changes from before. They are not saved yet.';
const SAVED = 'The menu you were making here was saved. It is with your other menus.';
const OUT_OF_DATE =
  'Somebody saved this menu after you made changes here, so it is shown as they saved it.';

/**
 * `was` is the menu as it is stored now, or null for a new one. A save can get through without its
 * answer arriving, so changes that are stored already are not offered again. Changes made to the
 * menu as it was before somebody else saved it cannot be put over theirs.
 */
export function resume(
  kept: KeptMenu | null,
  was: Menu | null,
  menus: Readonly<Record<string, Menu>>,
): Resumed {
  if (!kept) return { edit: null, notice: null };
  const made = toMenu(kept.edit, kept.was, menus);
  if (was && isSameMenu(made, was)) return { edit: null, notice: null };
  if (!was && Object.values(menus).some((menu) => isSameMenu(made, menu))) {
    return { edit: null, notice: SAVED };
  }
  if (!isSameMenu(kept.was, was)) return { edit: null, notice: OUT_OF_DATE };
  return { edit: kept.edit, notice: KEPT };
}
