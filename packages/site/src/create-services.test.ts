import { expect, test, vi } from 'vitest';
import type { MealDraft } from './menu/meal-draft.ts';
import { newMenuEdit } from './menu/edit-menu.ts';
import { NEW_TALK } from './new-recipe/kept-talk.ts';
import { createServices, type Surroundings } from './create-services.ts';

test('signing out forgets what was chosen here, which can name who is coming', () => {
  const held = new Map<string, string>();
  const storage = {
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
    removeItem: (key: string) => void held.delete(key),
  };
  const services = createServices({
    storage,
    tabStorage: storage,
    caches: undefined,
    platform: { setSession: vi.fn() } as unknown as Surroundings['platform'],
    ...({} as Omit<Surroundings, 'storage' | 'tabStorage' | 'caches' | 'platform'>),
  });
  const meal = { menu: 'example-lunch', plan: 'example-1' };
  const draft = { coming: { ids: ['robin'], others: 0 } } as unknown as MealDraft;
  services.session.start('example-token');
  services.drafts.write(meal, { draft, revision: 1 });
  services.menus.write(undefined, { edit: { ...newMenuEdit(), name: 'robin' }, was: null });
  services.talk.write({ ...NEW_TALK, eating: ['robin'] });
  expect([...held.values()].join().match(/robin/g)).toHaveLength(3);
  services.session.end();
  expect(services.drafts.read(meal)).toBeNull();
  expect([...held.values()].join()).not.toContain('robin');
});
