import { expect, test, vi } from 'vitest';
import config from '../config/assistant.json';
import { fakeOutside } from '../test/app.ts';
import { readPage } from './web-page.ts';

const LINK = 'https://recipes.example.test/soup';
const page = (html: string, type = 'text/html; charset=utf-8') =>
  fakeOutside(() => new Response(html, { headers: { 'Content-Type': type } }));

test('the recipe a page describes to search engines is used', async () => {
  const recipe = { '@type': ['Recipe'], name: 'Soup' };
  const described = JSON.stringify({ '@graph': [{ '@type': 'WebPage' }, recipe] });
  page(`<head><title> The
     soup </title><script type="application/ld+json">not json</script>
     <script type="application/ld+json">${described}</script></head><p>Buy a pan</p>`);
  const { title, content } = await readPage(LINK);
  expect(title).toBe('The\nsoup');
  expect(JSON.parse(content)).toEqual(recipe);
});

test('otherwise the words on the page are used, without its scripts', async () => {
  page('<title>Soup</title><script>track()</script><h1>Soup</h1><ul><li>3 leeks</li></ul>');
  expect(await readPage(LINK)).toEqual({ title: 'Soup', content: 'Soup\n3 leeks' });
});

test('a long page is cut', async () => {
  page(`<p>${'leek '.repeat(config.page.maxCharacters)}</p>`);
  expect((await readPage(LINK)).content).toHaveLength(config.page.maxCharacters);
});

test('nothing about the household goes with the request', async () => {
  const { sent } = page('<p>Soup</p>');
  await readPage(LINK);
  expect([...(sent[0]?.headers.keys() ?? [])].sort()).toEqual(['accept', 'user-agent']);
});

test.each([
  'soup',
  'file:///etc/passwd',
  'http://localhost/soup',
  'http://192.168.1.2/soup',
  'http://0x7f000001/soup',
  'http://[::1]/soup',
  'https://recipes.example.test:8443/soup',
  'https://name:password@recipes.example.test/soup',
  'https://name@recipes.example.test/soup',
])('%s is not fetched', async (link) => {
  const { sent } = page('<p>Soup</p>');
  await expect(readPage(link)).rejects.toMatchObject({ code: 'invalid' });
  expect(sent).toHaveLength(0);
});

test.each([
  ['a missing page', () => new Response('gone', { status: 404 })],
  ['a file', () => new Response('%PDF', { headers: { 'Content-Type': 'application/pdf' } })],
  ['an empty page', () => new Response('', { headers: { 'Content-Type': 'text/html' } })],
  [
    'a page that never ends',
    () =>
      new Response(`<p>Soup</p>${' '.repeat(config.page.maxBytes)}`, {
        headers: { 'Content-Type': 'text/html' },
      }),
  ],
])('%s asks for the text instead', async (_, answer) => {
  fakeOutside(answer);
  await expect(readPage(LINK)).rejects.toThrow('Paste the recipe’s text');
});

test('a site that cannot be reached asks for the text instead', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no route')));
  await expect(readPage(LINK)).rejects.toThrow('Paste the recipe’s text');
});
