import { expect, test, vi } from 'vitest';
import type { Menu } from '@cooking-assistant/core';
import { menu } from '../../../../tests/fixtures/index.ts';
import type { ApiClient } from '../api/client.ts';
import { saveMenu } from './save-menu.ts';

const renamed = { ...menu, name: 'Sunday lunch' };

/** A Worker that holds these menus, and remembers what it was sent. */
function holding(...held: Menu[]) {
  const menus = Object.fromEntries(held.map((one) => [one.id, one]));
  const sent: string[] = [];
  const ask = vi.fn((method: string, path: string) => {
    if (method !== 'GET') sent.push(`${method} ${path}`);
    return Promise.resolve({ recipes: {}, menus });
  });
  return { api: { ask } as unknown as Pick<ApiClient, 'ask'>, sent };
}

test('a new menu is added and a saved one is changed', async () => {
  const none = holding();
  await saveMenu(none.api, menu, null);
  expect(none.sent).toEqual(['POST /menus']);
  const one = holding(menu);
  await saveMenu(one.api, renamed, menu);
  expect(one.sent).toEqual([`PUT /menus/${menu.id}`]);
});

test('somebody else’s newer change is not written over, nor a menu of the same id', async () => {
  const newer = holding({ ...menu, name: 'Changed elsewhere' });
  await expect(saveMenu(newer.api, renamed, menu)).rejects.toMatchObject({ code: 'conflict' });
  await expect(saveMenu(newer.api, renamed, null)).rejects.toMatchObject({ code: 'conflict' });
  await expect(saveMenu(holding().api, renamed, menu)).rejects.toMatchObject({ code: 'conflict' });
  expect(newer.sent).toEqual([]);
});

test('trying again after a save that got through sends nothing', async () => {
  const { api, sent } = holding(renamed);
  await saveMenu(api, renamed, menu);
  await saveMenu(api, renamed, null);
  expect(sent).toEqual([]);
});
