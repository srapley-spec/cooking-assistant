/** Pictures of dishes that somebody else took and that anyone may use, from the data folder. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { omit, type PictureCredit, type Problem } from '@cooking-assistant/core';
import type { FoundPicture } from '../src/catalogue/catalogue.ts';

/** The folder in the data repository, and on the site. */
export const PICTURES = 'pictures';
export const CREDITS_FILE = `${PICTURES}/pictures.json`;

const SIZES = { url: '', small: '-small' } as const;
type Size = keyof typeof SIZES;

const fileOf = (recipe: string, size: Size): string => `${recipe}${SIZES[size]}.jpg`;

/** Nothing is published without saying who took it, and nobody is credited for nothing. */
export function pictureProblems(folder: string, credits: readonly PictureCredit[]): Problem[] {
  const place = join(folder, PICTURES);
  const there = existsSync(place)
    ? readdirSync(place).filter((file) => `${PICTURES}/${file}` !== CREDITS_FILE)
    : [];
  const credited = credits.flatMap(({ recipe }) => [
    fileOf(recipe, 'url'),
    fileOf(recipe, 'small'),
  ]);
  const problem = (message: string) => (file: string) => ({
    path: `${PICTURES}/${file}`,
    message,
  });
  return [
    ...credited.filter((file) => !there.includes(file)).map(problem('is credited but not there')),
    ...there.filter((file) => !credited.includes(file)).map(problem('does not say who took it')),
  ];
}

/** Named after what is in it, so that a changed picture is never taken from a browser's cache. */
function published(folder: string, recipe: string, size: Size) {
  const source = readFileSync(join(folder, PICTURES, fileOf(recipe, size)));
  const mark = createHash('sha256').update(source).digest('hex').slice(0, 8);
  return { source, fileName: `${PICTURES}/${recipe}${SIZES[size]}-${mark}.jpg` };
}

/** From the licence's own name, so that the two can never disagree. */
function licenceLink(licence: PictureCredit['licence']): Pick<FoundPicture, 'licenceUrl'> {
  if (licence === 'Public domain') return {};
  const at = 'https://creativecommons.org';
  if (licence === 'CC0 1.0') return { licenceUrl: `${at}/publicdomain/zero/1.0/` };
  const [, terms = '', version = ''] = licence.toLowerCase().split(' ');
  return { licenceUrl: `${at}/licenses/${terms}/${version}/` };
}

/** What the screens are told of each: where it is, and who took it. */
export const foundIn = (
  folder: string,
  credits: readonly PictureCredit[],
): Record<string, FoundPicture> =>
  Object.fromEntries(
    credits.map((credit) => {
      const at = (size: Size) => `/${published(folder, credit.recipe, size).fileName}`;
      const who = { ...omit(credit, ['recipe']), ...licenceLink(credit.licence) };
      return [credit.recipe, { ...who, url: at('url'), small: at('small') }];
    }),
  );

/** The pictures themselves, for the site to hold. */
export const pictureFiles = (folder: string, recipes: readonly string[]) =>
  recipes.flatMap((recipe) =>
    (Object.keys(SIZES) as Size[]).map((size) => {
      const { fileName, source } = published(folder, recipe, size);
      return [fileName, source] as const;
    }),
  );
