/** The only file that talks to GitHub. */
import { setTimeout } from 'node:timers/promises';
import type { CheckRun, PullRequest } from './decide.ts';
import type { Comment } from './review.ts';

const PAGE_SIZE = 100;
const WRITERS = ['admin', 'maintain', 'write'];
/** Checks count only when GitHub Actions reported them. */
const ACTIONS_APP = 'github-actions';
const STATUS_LENGTH = 140;
/** GitHub works out whether a pull request merges cleanly in the background. */
const MERGEABLE_READS = 6;
const MERGEABLE_WAIT_MS = 2000;

type Fetch = typeof fetch;
type Wait = (milliseconds: number) => Promise<unknown>;

export interface WorkflowRun {
  conclusion: string | null;
  /** When it last began, so a run started again counts from then. */
  startedAt: string;
}

interface PullResponse {
  number: number;
  title: string;
  body: string | null;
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
  readonly #wait: Wait;
  readonly #canWrite = new Map<string, Promise<boolean>>();

  constructor(options: {
    repository: string;
    token: string;
    api: string;
    fetch?: Fetch;
    wait?: Wait;
  }) {
    this.repository = options.repository;
    this.#token = options.token;
    this.#api = options.api;
    this.#fetch = options.fetch ?? fetch;
    this.#wait = options.wait ?? setTimeout;
  }

  async #call<T>(method: string, path: string, body?: object): Promise<T> {
    const place = [this.#api, 'repos', this.repository, path].filter(Boolean).join('/');
    const response = await this.#fetch(place, {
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

  /** Asks again while GitHub does not yet know whether it merges cleanly, then gives up. */
  async #settledPull(number: number): Promise<PullResponse> {
    for (let read = 1; ; read += 1) {
      const pull = await this.#call<PullResponse>('GET', `pulls/${number}`);
      if (pull.mergeable !== null || read === MERGEABLE_READS) return pull;
      await this.#wait(MERGEABLE_WAIT_MS);
    }
  }

  async pullRequest(number: number): Promise<PullRequest> {
    const pull = await this.#settledPull(number);
    const [files, comments, checks, holdsBase] = await Promise.all([
      this.#all(
        `pulls/${number}/files`,
        (page: { filename: string; previous_filename?: string }[]) => page,
      ),
      this.#comments(number),
      this.checks(pull.head.sha),
      this.#holds(pull.base.ref, pull.head.sha),
    ]);
    return {
      number,
      title: pull.title,
      headSha: pull.head.sha,
      headBranch: pull.head.ref,
      headRepository: pull.head.repo?.full_name ?? null,
      base: pull.base.ref,
      body: pull.body ?? '',
      holdsBase,
      draft: pull.draft,
      mergeable: pull.mergeable,
      paths: files.flatMap((file) => [file.filename, file.previous_filename ?? file.filename]),
      changedFiles: pull.changed_files,
      listedFiles: files.length,
      comments,
      checks,
    };
  }

  /** Whether `commit` has the newest commit of `base` in its history. */
  async #holds(base: string, commit: string): Promise<boolean> {
    const range = `${encodeURIComponent(base)}...${commit}`;
    const { behind_by } = await this.#call<{ behind_by: number }>('GET', `compare/${range}`);
    return behind_by === 0;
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

  /** GitHub leaves out what a re-run replaced, unless asked for `all`. */
  async checks(commit: string, attempts: 'latest' | 'all' = 'latest'): Promise<CheckRun[]> {
    const runs = await this.#all(
      `commits/${encodeURIComponent(commit)}/check-runs?filter=${attempts}`,
      (page: { check_runs: (CheckRun & { app: { slug: string } | null })[] }) => page.check_runs,
    );
    return runs.filter(({ app }) => app?.slug === ACTIONS_APP);
  }

  /** Whether a check run ever got a machine. GitHub gives up on one that waits too long. */
  async hadMachine(checkRun: number): Promise<boolean> {
    const job = await this.#call<{ runner_id: number | null }>('GET', `actions/jobs/${checkRun}`);
    return Boolean(job.runner_id);
  }

  /** GitHub refuses if the pull request has moved past `headSha`. */
  async merge({ number, headSha }: PullRequest, method: string): Promise<void> {
    await this.#call('PUT', `pulls/${number}/merge`, { merge_method: method, sha: headSha });
  }

  async startWorkflow(workflow: string, ref: string): Promise<void> {
    await this.#call('POST', `actions/workflows/${workflow}/dispatches`, { ref });
  }

  /** When anybody last pushed to this repository, by GitHub's own clock. */
  async lastPush(): Promise<string> {
    const { pushed_at } = await this.#call<{ pushed_at: string }>('GET', '');
    return pushed_at;
  }

  async newestRuns(workflow: string): Promise<WorkflowRun[]> {
    const { workflow_runs } = await this.#call<{
      workflow_runs: { conclusion: string | null; run_started_at: string }[];
    }>('GET', `actions/workflows/${workflow}/runs?per_page=${PAGE_SIZE}`);
    return workflow_runs.map(({ conclusion, run_started_at }) => ({
      conclusion,
      startedAt: run_started_at,
    }));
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

/** GitHub as the workflow that is running sees it. */
export function gitHubFromEnv(env: NodeJS.ProcessEnv = process.env): GitHub {
  const required = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
  };
  return new GitHub({
    repository: required('GITHUB_REPOSITORY'),
    token: required('GITHUB_TOKEN'),
    api: required('GITHUB_API_URL'),
  });
}
