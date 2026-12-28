/** The only file that talks to GitHub. */
import type { CheckRun, PullRequest } from './decide.ts';
import type { Comment } from './review.ts';

const PAGE_SIZE = 100;
const WRITERS = ['admin', 'maintain', 'write'];
/** Checks count only when GitHub Actions reported them. */
const ACTIONS_APP = 'github-actions';
const STATUS_LENGTH = 140;

type Fetch = typeof fetch;

interface PullResponse {
  number: number;
  title: string;
  draft: boolean;
  mergeable: boolean | null;
  changed_files: number;
  head: { sha: string; ref: string; repo: { full_name: string } | null };
  base: { ref: string };
}

export class GitHub {
  readonly repository: string;
  readonly #token: string;
  readonly #api: string;
  readonly #fetch: Fetch;
  readonly #canWrite = new Map<string, Promise<boolean>>();

  constructor(options: { repository: string; token: string; api: string; fetch?: Fetch }) {
    this.repository = options.repository;
    this.#token = options.token;
    this.#api = options.api;
    this.#fetch = options.fetch ?? fetch;
  }

  async #call<T>(method: string, path: string, body?: object): Promise<T> {
    const response = await this.#fetch(`${this.#api}/repos/${this.repository}/${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${this.#token}`,
        'x-github-api-version': '2022-11-28',
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`);
    return (text ? JSON.parse(text) : null) as T;
  }

  /** Every page of a list. `pick` finds the list in a page. */
  async #all<Page, Item>(path: string, pick: (page: Page) => Item[]): Promise<Item[]> {
    const items: Item[] = [];
    const joiner = path.includes('?') ? '&' : '?';
    for (let page = 1; ; page += 1) {
      const query = `${path}${joiner}per_page=${PAGE_SIZE}&page=${page}`;
      const found = pick(await this.#call<Page>('GET', query));
      items.push(...found);
      if (found.length < PAGE_SIZE) return items;
    }
  }

  openPullRequests(base: string): Promise<number[]> {
    return this.#all(
      `pulls?state=open&sort=created&direction=asc&base=${encodeURIComponent(base)}`,
      (page: { number: number }[]) => page.map(({ number }) => number),
    );
  }

  async pullRequest(number: number): Promise<PullRequest> {
    const pull = await this.#call<PullResponse>('GET', `pulls/${number}`);
    const [files, comments, checks] = await Promise.all([
      this.#all(
        `pulls/${number}/files`,
        (page: { filename: string; previous_filename?: string }[]) => page,
      ),
      this.#comments(number),
      this.checks(pull.head.sha),
    ]);
    return {
      number,
      title: pull.title,
      headSha: pull.head.sha,
      headBranch: pull.head.ref,
      headRepository: pull.head.repo?.full_name ?? null,
      base: pull.base.ref,
      draft: pull.draft,
      mergeable: pull.mergeable,
      paths: files.flatMap((file) => [file.filename, file.previous_filename ?? file.filename]),
      changedFiles: pull.changed_files,
      listedFiles: files.length,
      comments,
      checks,
    };
  }

  async #comments(number: number): Promise<Comment[]> {
    const comments = await this.#all(
      `issues/${number}/comments`,
      (page: { body: string | null; user: { login: string } | null }[]) => page,
    );
    return Promise.all(
      comments.map(async ({ body, user }) => ({
        body: body ?? '',
        canWrite: user !== null && (await this.#mayPush(user.login)),
      })),
    );
  }

  #mayPush(login: string): Promise<boolean> {
    const known = this.#canWrite.get(login);
    if (known) return known;
    const path = `collaborators/${encodeURIComponent(login)}/permission`;
    const asked = this.#call<{ permission: string }>('GET', path).then(
      ({ permission }) => WRITERS.includes(permission),
      () => false,
    );
    this.#canWrite.set(login, asked);
    return asked;
  }

  async checks(commit: string): Promise<CheckRun[]> {
    const runs = await this.#all(
      `commits/${encodeURIComponent(commit)}/check-runs`,
      (page: { check_runs: (CheckRun & { app: { slug: string } | null })[] }) => page.check_runs,
    );
    return runs.filter(({ app }) => app?.slug === ACTIONS_APP);
  }

  /** GitHub refuses if the pull request has moved past `headSha`. */
  async merge({ number, headSha }: PullRequest): Promise<void> {
    await this.#call('PUT', `pulls/${number}/merge`, { merge_method: 'squash', sha: headSha });
  }

  async startWorkflow(workflow: string, ref: string): Promise<void> {
    await this.#call('POST', `actions/workflows/${workflow}/dispatches`, { ref });
  }

  /** Shown on the pull request beside its checks. */
  async report(commit: string, merged: boolean, description: string): Promise<void> {
    await this.#call('POST', `statuses/${commit}`, {
      context: 'merge-when-green',
      state: merged ? 'success' : 'pending',
      description: description.slice(0, STATUS_LENGTH),
    });
  }
}
