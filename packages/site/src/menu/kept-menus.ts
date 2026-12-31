import type { Menu } from '@cooking-assistant/core';
import { Kept, type KeyValueStorage } from '../live/kept.ts';
import type { MenuEdit } from './edit-menu.ts';

/** What was changed, and the menu as it was saved when that began: null for a new one. */
export interface KeptMenu {
  edit: MenuEdit;
  was: Menu | null;
}

/** Of the menus being made here, the one that has no id yet. Core gives no menu an empty id. */
const NEW = '';

/** Change the number when `KeptMenu` changes, so that an older one is not read as this one. */
const KEY = 'menu-edits-1';

/** Menus not saved yet, so that looking at a recipe and coming back loses nothing. */
export class KeptMenus {
  private readonly kept: Kept<Record<string, KeptMenu>>;

  constructor(storage: KeyValueStorage) {
    this.kept = new Kept(storage, KEY);
  }

  read(id: string | undefined): KeptMenu | null {
    return this.kept.read()?.[id ?? NEW] ?? null;
  }

  write(id: string | undefined, menu: KeptMenu): void {
    this.kept.write({ ...this.kept.read(), [id ?? NEW]: menu });
  }

  forget(id: string | undefined): void {
    const others = Object.entries(this.kept.read() ?? {}).filter(([held]) => held !== (id ?? NEW));
    this.kept.write(Object.fromEntries(others));
  }

  clear(): void {
    this.kept.clear();
  }
}
