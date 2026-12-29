import { expect, test, vi } from 'vitest';
import type { MealDraft } from './menu/meal-draft.ts';
import { createServices, type Surroundings } from './create-services.ts';

test('signing out forgets what was chosen here, which can name who is coming', () => {
  const held = new Map<string, string>();
  const services = createServices({
    storage: {
      getItem: (key) => held.get(key) ?? null,
      setItem: (key, value) => void held.set(key, value),
      removeItem: (key) => void held.delete(key),
    },
    caches: undefined,
    platform: { setSession: vi.fn() } as unknown as Surroundings['platform'],
    ...({} as Omit<Surroundings, 'storage' | 'caches' | 'platform'>),
  });
  const meal = { menu: 'example-lunch', plan: 'example-1' };
  const draft = { coming: { ids: ['robin'], others: 0 } } as unknown as MealDraft;
  services.session.start('example-token');
  services.drafts.write(meal, { draft, revision: 1 });
  expect([...held.values()].join()).toContain('robin');
  services.session.end();
  expect(services.drafts.read(meal)).toBeNull();
  expect([...held.values()].join()).not.toContain('robin');
});
