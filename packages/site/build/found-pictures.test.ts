import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pictures } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { pictureFiles } from './found-pictures.ts';
import { readSiteData } from './site-data.ts';

const EXAMPLES = fileURLToPath(new URL('../../../tests/fixtures', import.meta.url));
const ID = 'example-steamed-carrots';

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'pictures-'));
  cpSync(EXAMPLES, folder, { recursive: true });
});
afterEach(() => rmSync(folder, { recursive: true }));

const at = (file: string) => join(folder, 'pictures', file);

function credit(change: (pictures: Pictures['pictures']) => object[]): void {
  const { v, pictures } = JSON.parse(readFileSync(at('pictures.json'), 'utf8')) as Pictures;
  writeFileSync(at('pictures.json'), JSON.stringify({ v, pictures: change(pictures) }));
}

test('a picture is published with who took it, at an address that changes when it does', () => {
  const found = () => readSiteData(folder).found?.[ID];
  const before = found();
  expect(before).toMatchObject({ author: 'A. Photographer', licence: 'CC BY-SA 4.0' });
  const files = pictureFiles(folder, [ID]);
  expect(files.map(([name]) => `/${name}`)).toEqual([before?.url, before?.small]);
  expect(files[0]?.[1]).toEqual(readFileSync(at(`${ID}.jpg`)));
  cpSync(at(`${ID}-small.jpg`), at(`${ID}.jpg`));
  expect(found()?.url).not.toBe(before?.url);
  expect(found()?.small).toBe(before?.small);
});

test('a picture nobody is credited for stops the build', () => {
  cpSync(at(`${ID}.jpg`), at('example-soup.jpg'));
  expect(() => readSiteData(folder)).toThrow('pictures/example-soup.jpg: does not say who took it');
});

test('a credit with no picture, and one with no small copy, stop the build', () => {
  rmSync(at(`${ID}-small.jpg`));
  expect(() => readSiteData(folder)).toThrow(`pictures/${ID}-small.jpg: is credited but not there`);
});

test('two for one recipe, or a licence with no link to it, stop the build', () => {
  credit((all) => [...all, ...all]);
  expect(() => readSiteData(folder)).toThrow('has more than one');
  credit(([one]) => [{ ...one, licenceUrl: undefined }]);
  expect(() => readSiteData(folder)).toThrow('pictures/pictures.json');
});

test('a recipe that has gone takes its picture with it, and the site still builds', () => {
  cpSync(at(`${ID}.jpg`), at('gone.jpg'));
  cpSync(at(`${ID}-small.jpg`), at('gone-small.jpg'));
  credit(([one]) => [{ ...one, recipe: 'gone' }, ...(one ? [one] : [])]);
  expect(Object.keys(readSiteData(folder).found ?? {})).toEqual([ID]);
});

test('a folder with no pictures is fit to publish', () => {
  rmSync(join(folder, 'pictures'), { recursive: true });
  expect(readSiteData(folder).found).toEqual({});
});
