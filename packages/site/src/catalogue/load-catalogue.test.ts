import { expect, test, vi } from 'vitest';
import { createCatalogueLoader } from './load-catalogue.ts';

test('it is asked for once, however many screens want it', async () => {
  const fetch = vi.fn(() => Promise.resolve(Response.json({ v: 1 })));
  const load = createCatalogueLoader(fetch);
  expect(await Promise.all([load(), load()])).toEqual([{ v: 1 }, { v: 1 }]);
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/data/catalogue.json');
});

test('after a failure, asking again tries again', async () => {
  const fetch = vi
    .fn(() => Promise.resolve(Response.json({ v: 1 })))
    .mockResolvedValueOnce(new Response(null, { status: 500 }));
  const load = createCatalogueLoader(fetch);
  await expect(load()).rejects.toThrow('500');
  expect(await load()).toEqual({ v: 1 });
});
