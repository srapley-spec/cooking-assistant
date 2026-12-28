/** Reads the recipe out of a web page somebody pasted a link to. */
import { ApiError } from '../api/api-error.ts';
import config from '../config/assistant.json';

const { maxBytes, maxCharacters, timeoutSeconds } = config.page;

const unreadable = () =>
  new ApiError('invalid', 'That page could not be read. Paste the recipe’s text instead.');

/** A public web address by name, on the usual port, with no sign-in in it. */
function publicAddress(link: string): URL {
  const url = URL.canParse(link) ? new URL(link) : null;
  const isPublic =
    url &&
    /^https?:$/.test(url.protocol) &&
    url.port === '' &&
    url.username === '' &&
    url.password === '' &&
    /\.[a-z][a-z0-9-]*$/i.test(url.hostname);
  if (!isPublic) throw new ApiError('invalid', 'That is not the address of a web page.');
  return url;
}

async function fetchPage(url: URL): Promise<Response> {
  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'text/html', 'User-Agent': 'cooking-assistant' },
      signal: AbortSignal.timeout(timeoutSeconds * 1000),
    });
  } catch {
    throw unreadable();
  }
  const isPage = response.headers.get('Content-Type')?.includes('text/html') ?? false;
  if (!response.ok || !isPage) throw unreadable();
  return response;
}

/** Stops a page that never ends. */
function limited(): TransformStream<Uint8Array, Uint8Array> {
  let size = 0;
  return new TransformStream({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > maxBytes) controller.error(new Error('Too long'));
      else controller.enqueue(chunk);
    },
  });
}

class Collected {
  private readonly pieces: string[] = [];

  element() {
    this.pieces.push('\n');
  }

  text({ text }: Text) {
    this.pieces.push(text);
  }

  whole(): string {
    return this.pieces
      .join('')
      .replaceAll(/[^\S\n]+/g, ' ')
      .replaceAll(/\s*\n\s*/g, '\n')
      .trim();
  }
}

/** Keeps the text of each element it meets apart. */
const collectInto = (all: Collected[]) => ({
  element: () => void all.push(new Collected()),
  text: (chunk: Text) => all.at(-1)?.text(chunk),
});

const isRecipe = (item: unknown): boolean =>
  typeof item === 'object' &&
  item !== null &&
  '@type' in item &&
  [item['@type']].flat().includes('Recipe');

function itemsIn(json: unknown): unknown[] {
  if (Array.isArray(json)) return json.flatMap(itemsIn);
  if (typeof json !== 'object' || json === null) return [];
  return [json, ...('@graph' in json ? itemsIn(json['@graph']) : [])];
}

/** The recipe a page describes for search engines, if it does. It is cleaner than the page. */
function describedRecipe(script: string): unknown {
  try {
    return itemsIn(JSON.parse(script)).find(isRecipe);
  } catch {
    return undefined;
  }
}

export interface Page {
  title: string;
  /** The recipe as the page describes it to search engines, or else the page's text. */
  content: string;
}

export async function readPage(link: string): Promise<Page> {
  const response = await fetchPage(publicAddress(link));
  const titles: Collected[] = [];
  const words = new Collected();
  const scripts: Collected[] = [];
  const rewriter = new HTMLRewriter()
    .on('title', collectInto(titles))
    .on('script[type="application/ld+json"]', collectInto(scripts))
    .on('h1, h2, h3, h4, p, li, td', words);
  try {
    const body = response.body?.pipeThrough(limited()) ?? null;
    await rewriter.transform(new Response(body)).arrayBuffer();
  } catch {
    throw unreadable();
  }
  const described = scripts.map((script) => describedRecipe(script.whole())).find(Boolean);
  const content = described ? JSON.stringify(described) : words.whole();
  if (!content) throw unreadable();
  // Later titles belong to drawings on the page.
  return { title: titles[0]?.whole() ?? '', content: content.slice(0, maxCharacters) };
}
