/** A Worker that answers with the agreed examples, so a screen is tested against the contract. */
import { readdirSync, readFileSync } from 'node:fs';
import type { Page, Route } from '@playwright/test';
import { inventCategories } from './invented-home.ts';

interface Answer {
  status: number;
  body?: unknown;
}

interface Contract {
  name: string;
  request: { method: string; path: string; body?: { job?: string } };
  responses: Record<string, Answer>;
}

export interface Sent {
  method: string;
  path: string;
  query: string;
  body: unknown;
}

const FOLDER = new URL('../contracts/i2/', import.meta.url);
const BASE = '/api/v1';
const TOKEN_KEY = 'device-token';

const CONTRACTS = readdirSync(FOLDER)
  .filter((file) => file.endsWith('.json'))
  .map((file) => JSON.parse(readFileSync(new URL(file, FOLDER), 'utf8')) as Contract);

function contract(name: string): Contract {
  const found = CONTRACTS.find((one) => one.name === name);
  if (!found) throw new Error(`No contract is called ${name}`);
  return found;
}

/** The body of an agreed answer, copied so that a test can change it. */
export const agreed = <T>(name: string, response = 'ok'): T =>
  structuredClone(contract(name).responses[response]?.body) as T;

/** A real picture, two dots wide, to choose as a photo. */
export const PHOTO = {
  name: 'photo.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADUlEQVR4nGM4kWIERAAKxQK9KV6Y1QAAAABJRU5ErkJggg==',
    'base64',
  ),
};

/** Another, of a different shape, to tell the two apart by. */
export const OTHER_PHOTO = {
  ...PHOTO,
  name: 'other.png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAACCAIAAAAW4yFwAAAAEElEQVR4nGP4//8/g4CAAAASVgMuDYAb6gAAAABJRU5ErkJggg==',
    'base64',
  ),
};

/** What a photo was sent as: its first bytes say whether it really is a JPEG. */
export const isJpeg = ({ type, data }: { type: string; data: string }): boolean =>
  type === 'image/jpeg' && data.startsWith('/9j/');

interface Asked {
  job?: string;
  images?: unknown[];
  cooked?: boolean;
  context?: { howMuch?: unknown };
}

const kindOf = (asked: Asked | null | undefined): string => {
  const { job, images, cooked, context } = asked ?? {};
  return JSON.stringify([job, ...[images, cooked, context?.howMuch].map(Boolean)]);
};

/** One job can be agreed twice: with photos or what was said about size, and without. */
const isAlike = (agreedBody: Asked | null | undefined, body: Asked | null) =>
  kindOf(agreedBody) === kindOf(body);

const matches = (pattern: string, path: string) =>
  new RegExp(`^${pattern.replaceAll(/:\w+/g, '[^/]+')}$`).test(path);

export class ContractWorker {
  readonly sent: Sent[] = [];
  private readonly answers = new Map<string, Answer>();

  /** Answers a request with something other than its agreed success. */
  answer(name: string, response: string | Answer): void {
    const answer = typeof response === 'string' ? contract(name).responses[response] : response;
    if (!answer) throw new Error(`${name} has no answer like that`);
    this.answers.set(name, answer);
  }

  /** What was sent to one address, latest last. */
  sentTo(method: string, path: string): unknown[] {
    return this.sent
      .filter((one) => one.method === method && one.path === path)
      .map(({ body }) => body);
  }

  /** What each request to one address asked for after the question mark. */
  queries(path: string): string[] {
    return this.sent.filter((one) => one.path === path).map(({ query }) => query);
  }

  async handle(route: Route): Promise<void> {
    const request = route.request();
    const method = request.method();
    const { pathname, search: query } = new URL(request.url());
    const path = pathname.slice(BASE.length);
    const body = request.postDataJSON() as Asked | null;
    this.sent.push({ method, path, query, body });
    const asked = CONTRACTS.filter(
      (one) =>
        one.request.method === method &&
        matches(one.request.path, path) &&
        isAlike(one.request.body, body),
    );
    // An exact address is a better match than one with a varying part.
    const best = asked.find((one) => one.request.path === path) ?? asked[0];
    const answer = best && (this.answers.get(best.name) ?? best.responses['ok']);
    if (!answer)
      return route.fulfill({ status: 404, json: agreed<unknown>('drafts-read', 'not-found') });
    return route.fulfill({
      status: answer.status,
      ...(answer.body === undefined ? {} : { json: answer.body }),
    });
  }
}

/** Opens the site as a device that nobody has signed in on. */
export async function signedOutWith(page: Page): Promise<ContractWorker> {
  const worker = new ContractWorker();
  // Nothing saved since the site was built, so the built recipes are the ones shown.
  worker.answer('library-read', { status: 200, body: { v: 1, recipes: {}, menus: {} } });
  await inventCategories(page);
  await page.route(`**${BASE}/**`, (route) => worker.handle(route));
  return worker;
}

/** What the Worker keeps to itself, which only a device that is signed in is told. */
export const nobodyHasCooked = (
  worker: ContractWorker,
  notCooked: string[],
  recipes: Record<string, object> = {},
): void =>
  worker.answer('library-read', {
    status: 200,
    body: { v: 1, recipes, menus: {}, notCooked },
  });

/** Opens the site as a device that has already signed in. */
export async function signedInWith(page: Page): Promise<ContractWorker> {
  await page.addInitScript(([key, token]) => localStorage.setItem(key, token), [
    TOKEN_KEY,
    'example-token',
  ] as const);
  return signedOutWith(page);
}
