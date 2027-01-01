/** A GitHub that keeps one repository in memory and answers only what the Worker may ask of it. */
import { blobName } from '../data/copy.ts';
import { fakeOutside } from './app.ts';
import { TEST_BINDINGS } from './bindings.ts';

type Tree = Record<string, string>;
interface Commit {
  tree: string;
  parents: string[];
  message: string;
}

interface NewTree {
  base_tree: string;
  tree: { path: string; content?: string; sha?: string }[];
}

const ROOT = `https://api.github.com/repos/${TEST_BINDINGS.DATA_REPOSITORY}/git/`;
const fixtures = import.meta.glob<string>(
  '../../../tests/fixtures/{recipes,menus,food-safety,categories,cupboard}/*.json',
  { query: '?raw', import: 'default', eager: true },
);

/** Fixtures that are one file of settings there, named after their folder here. */
const CONFIG = ['food-safety', 'categories', 'cupboard'];

/** The invented fixtures, laid out as the data repository is. */
export function inventedFiles(): Record<string, string> {
  const files: Record<string, string> = {};
  for (const [path, text] of Object.entries(fixtures)) {
    const [folder = '', name = ''] = path.split('/').slice(-2);
    files[CONFIG.includes(folder) ? `config/${folder}.json` : `${folder}/${name}`] = text;
  }
  return files;
}

/** Base64 as GitHub sends it: broken into lines. */
const inLines = (base64: string) => base64.replaceAll(/.{60}/g, '$&\n');

export class FakeGitHub {
  readonly asked: string[] = [];
  /** Set to make every request fail, as in an outage. */
  isDown = false;
  /** Answers for everywhere that is not GitHub. */
  elsewhere: (request: Request) => Response = () => new Response();
  /** Called just before the branch moves, to let somebody else's commit in first. */
  beforeMove: (() => Promise<void>) | undefined;
  head = '';
  private readonly blobs = new Map<string, string>();
  private readonly trees = new Map<string, Tree>();
  private readonly commits = new Map<string, Commit>();
  private count = 0;

  static async with(files: Record<string, string> = inventedFiles()): Promise<FakeGitHub> {
    const github = new FakeGitHub();
    await github.commitElsewhere(files);
    return github;
  }

  /** Names look like git's, because records are checked for them. */
  private name(): string {
    this.count += 1;
    return this.count.toString(16).padStart(40, '0');
  }

  private async keep(bytes: Uint8Array): Promise<string> {
    const name = await blobName(bytes);
    this.blobs.set(name, btoa(String.fromCharCode(...bytes)));
    return name;
  }

  /** A commit made by somebody other than the Worker. Null removes a file. */
  async commitElsewhere(files: Record<string, string | null>) {
    const kept = Object.entries(this.files()).filter(([path]) => files[path] !== null);
    const added = await Promise.all(
      Object.entries(files)
        .filter((entry): entry is [string, string] => entry[1] !== null)
        .map(async ([path, text]) => [path, await this.keep(new TextEncoder().encode(text))]),
    );
    const tree = Object.fromEntries([...kept, ...added]) as Tree;
    this.moveTo({ tree: this.addTree(tree), parents: [this.head], message: 'Elsewhere' });
  }

  private addTree(tree: Tree): string {
    const name = this.name();
    this.trees.set(name, tree);
    return name;
  }

  private moveTo(commit: Commit) {
    this.head = this.name();
    this.commits.set(this.head, commit);
  }

  /** Path to blob, at the branch's newest commit. */
  files(): Tree {
    return this.trees.get(this.commits.get(this.head)?.tree ?? '') ?? {};
  }

  message(): string {
    return this.commits.get(this.head)?.message ?? '';
  }

  text(path: string): string {
    const bytes = atob(this.blobs.get(this.files()[path] ?? '') ?? '');
    return new TextDecoder().decode(Uint8Array.from(bytes, (char) => char.charCodeAt(0)));
  }

  json<T>(path: string): T {
    return JSON.parse(this.text(path)) as T;
  }

  /** Answers a request to GitHub, or null for one to anywhere else. */
  async answer(request: Request): Promise<Response | null> {
    if (!request.url.startsWith(ROOT)) return null;
    const what = `${request.method} ${request.url.slice(ROOT.length)}`;
    this.asked.push(what);
    if (this.isDown) return new Response('down', { status: 502 });
    if (request.headers.get('Authorization') !== `Bearer ${TEST_BINDINGS.GITHUB_DATA_TOKEN}`) {
      return new Response('bad credentials', { status: 401 });
    }
    return request.method === 'GET' ? this.read(what) : this.write(what, await request.json());
  }

  private read(what: string): Response {
    const [kind, name = ''] = what.replace('GET ', '').replace(/\?.*/, '').split('/');
    if (what === 'GET ref/heads/main') return Response.json({ object: { sha: this.head } });
    const commit = this.commits.get(name);
    if (kind === 'commits' && commit) return Response.json({ tree: { sha: commit.tree } });
    const tree = this.trees.get(name);
    if (kind === 'trees' && tree) {
      const entries = Object.entries(tree).map(([path, sha]) => ({ path, sha, type: 'blob' }));
      return Response.json({ tree: entries, truncated: false });
    }
    const blob = this.blobs.get(name);
    if (kind === 'blobs' && blob !== undefined) {
      // The blob is kept as base64 already. Encoding it again would garble every accent.
      return Response.json({ content: inLines(blob), encoding: 'base64' });
    }
    return new Response('not found', { status: 404 });
  }

  private async write(what: string, body: unknown): Promise<Response> {
    if (what === 'POST blobs') {
      const { content } = body as { content: string };
      const bytes = Uint8Array.from(atob(content), (char) => char.charCodeAt(0));
      return Response.json({ sha: await this.keep(bytes) }, { status: 201 });
    }
    if (what === 'POST trees') return this.writeTree(body as NewTree);
    if (what === 'POST commits') {
      const commit = body as Commit;
      const sha = this.name();
      this.commits.set(sha, commit);
      return Response.json({ sha }, { status: 201 });
    }
    if (what === 'PATCH refs/heads/main') return this.move(body as { sha: string });
    return new Response('not found', { status: 404 });
  }

  private async writeTree(body: NewTree): Promise<Response> {
    const tree = { ...this.trees.get(body.base_tree) };
    for (const { path, content, sha } of body.tree) {
      tree[path] = sha ?? (await this.keep(new TextEncoder().encode(content ?? '')));
    }
    return Response.json({ sha: this.addTree(tree) }, { status: 201 });
  }

  private async move({ sha }: { sha: string }): Promise<Response> {
    const intrude = this.beforeMove;
    this.beforeMove = undefined;
    await intrude?.();
    if (this.commits.get(sha)?.parents[0] !== this.head) {
      return Response.json({ message: 'Update is not a fast forward' }, { status: 422 });
    }
    this.head = sha;
    return Response.json({ object: { sha } });
  }
}

/** Puts a fake GitHub in the outside world, where everything else answers with nothing. */
export async function fakeGitHub(files?: Record<string, string>) {
  const github = await FakeGitHub.with(files);
  const outside = fakeOutside(
    async (_, request) => (await github.answer(request)) ?? github.elsewhere(request),
  );
  return Object.assign(github, { sent: outside.sent });
}
