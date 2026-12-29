import { describe, expect, test, vi } from 'vitest';
import { answer, policyFor } from './answer.ts';
import { createOffline } from './offline.ts';

describe('what may be answered from this device', () => {
  test.each([
    ['GET', '/api/v1/cooks/active', 'network-only'],
    ['POST', '/cook/', 'network-only'],
    ['GET', '/assets/index-abc.js', 'kept-first'],
    ['GET', '/cook/', 'network-first'],
    ['GET', '/data/catalogue.json', 'network-first'],
  ])('%s %s is %s', (method, path, policy) => {
    expect(policyFor(method, path)).toBe(policy);
  });
});

describe('how a request is answered', () => {
  const kept = (...paths: string[]) => ({
    match: (path: string) =>
      Promise.resolve(paths.includes(path) ? new Response(`kept ${path}`) : undefined),
  });
  const online = () => Promise.resolve(new Response('fresh'));
  const offline = () => Promise.reject(new TypeError('no network'));

  const forever = () => new Promise<void>(() => undefined);
  const outOfPatience = () => Promise.resolve();

  test('a network that hangs is not waited for when the page is kept', async () => {
    const hung = () => new Promise<Response>(() => undefined);
    const page = { kept: kept('/cook/'), ask: hung, wait: outOfPatience };
    expect(await (await answer('network-first', '/cook/', page)).text()).toBe('kept /cook/');
  });

  test('a slow network is still waited for when nothing is kept', async () => {
    const slow = () =>
      new Promise<Response>((done) => setTimeout(() => done(new Response('slow')), 5));
    const page = { kept: kept(), ask: slow, wait: outOfPatience };
    expect(await (await answer('network-first', '/cook/', page)).text()).toBe('slow');
  });

  test('a page is fresh when it can be, and kept when it cannot', async () => {
    const pages = kept('/cook/');
    expect(
      await (
        await answer('network-first', '/cook/', { kept: pages, ask: online, wait: forever })
      ).text(),
    ).toBe('fresh');
    expect(
      await (
        await answer('network-first', '/cook/', { kept: pages, ask: offline, wait: forever })
      ).text(),
    ).toBe('kept /cook/');
  });

  test('an address without its slash finds its page', async () => {
    const found = await answer('network-first', '/cook', {
      kept: kept('/cook/'),
      ask: offline,
      wait: forever,
    });
    expect(await found.text()).toBe('kept /cook/');
  });

  test('something never kept fails as it would have', async () => {
    await expect(
      answer('network-first', '/elsewhere', { kept: kept(), ask: offline, wait: forever }),
    ).rejects.toThrow('no network');
  });

  test('a file that cannot change is not asked for again', async () => {
    const ask = vi.fn(online);
    await answer('kept-first', '/assets/a.js', { kept: kept('/assets/a.js'), ask, wait: forever });
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('the recipes of a cook', () => {
  test('the wanted ones are kept, others go, and a failed one loses nothing', async () => {
    const held = [
      { url: 'https://example.test/recipes/old' },
      { url: 'https://example.test/recipes/a' },
    ];
    const remove = vi.fn<(request: unknown) => Promise<boolean>>(() => Promise.resolve(true));
    const add = vi.fn((path: string) =>
      path.endsWith('a') ? Promise.reject(new TypeError('no network')) : Promise.resolve(),
    );
    const cache = { keys: () => Promise.resolve(held), delete: remove, add };
    await createOffline({ open: () => Promise.resolve(cache as never) }).keepRecipes(['a', 'b']);
    expect(remove.mock.calls).toEqual([[held[0]]]);
    expect(add.mock.calls).toEqual([['/recipes/a'], ['/recipes/b']]);
  });

  test('a browser with no such storage is left alone', async () => {
    await expect(createOffline(undefined).keepRecipes(['a'])).resolves.toBeUndefined();
  });
});
