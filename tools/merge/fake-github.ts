/** For tests: a GitHub that holds invented pull requests and records what it is asked to change. */
import { GitHub } from './github.ts';

export const shaOf = (number: number): string => String(number).repeat(40);

export interface FakePull {
  number: number;
  comments?: { body: string; user: { login: string } }[];
  /** Answers to one read after another; the last repeats. */
  mergeable?: (boolean | null)[];
  changedFiles?: number;
  body?: string;
  /** How many commits of main it does not have. */
  behind?: number;
}

const PASSED = { id: 1, name: 'tests', status: 'completed', conclusion: 'success' };
const CHECK_RUNS = [
  { ...PASSED, app: { slug: 'github-actions' } },
  { ...PASSED, id: 2, conclusion: 'failure', app: { slug: 'someone-else' } },
];

interface RunOnMain {
  name?: string;
  /** Null while it is queued or running. */
  conclusion: string | null;
  /** The machine it ran on. GitHub answers 0 for a run it dropped before it had one. */
  machine?: number;
}

const checkRunOnMain = ({ name = PASSED.name, conclusion }: RunOnMain, index: number) => ({
  id: index + 1,
  name,
  status: conclusion ? 'completed' : 'queued',
  conclusion,
  app: { slug: 'github-actions' },
});

export const passBy = (login: string, number: number) => ({
  body: `9.1 PASS ${shaOf(number)}`,
  user: { login },
});

export const reviewed = (number: number, more: Partial<FakePull> = {}): FakePull => ({
  number,
  comments: [passBy('writer', number)],
  ...more,
});

function pullResponse({ number, mergeable = [true], changedFiles = 1, body }: FakePull) {
  return {
    number,
    title: 'A change',
    body: body ?? null,
    draft: false,
    mergeable: mergeable.length > 1 ? mergeable.shift() : mergeable[0],
    changed_files: changedFiles,
    head: { sha: shaOf(number), ref: 'claude/a', repo: { full_name: 'o/r' } },
    base: { ref: 'main' },
  };
}

interface FakeAnswers {
  /** Matches the writes that GitHub answers with an error. */
  refuses?: RegExp;
  /** Every run on main, oldest first. */
  mainRuns?: RunOnMain[];
}

export function fakeGitHub(
  pulls: FakePull[],
  { refuses = /^nothing$/, mainRuns = [{ conclusion: 'success' }] }: FakeAnswers = {},
) {
  const writes: string[] = [];
  const waits: number[] = [];
  const find = (number: number): FakePull => {
    const pull = pulls.find((candidate) => candidate.number === number);
    if (!pull) throw new Error(`No invented pull request ${number}`);
    return pull;
  };

  const lists: [RegExp, (number: number) => unknown[]][] = [
    [/^pulls\?/, () => pulls.map(({ number }) => ({ number }))],
    [/^pulls\/(\d+)\/files/, () => [{ filename: 'a.ts', previous_filename: 'old/a.ts' }]],
    [/^issues\/(\d+)\/comments/, (number) => find(number).comments ?? []],
  ];
  const single: [RegExp, (id: string) => unknown][] = [
    [/^commits\/main\/check-runs/, () => ({ check_runs: mainRuns.map(checkRunOnMain) })],
    [/^commits\/.*\/check-runs/, () => ({ check_runs: CHECK_RUNS })],
    [/^collaborators\/writer\//, () => ({ permission: 'admin' })],
    [/^actions\/jobs\/(\d+)$/, (id) => ({ runner_id: mainRuns[Number(id) - 1]?.machine ?? 0 })],
    [
      /^compare\/main\.\.\.(\d+)$/,
      (sha) => ({ behind_by: pulls.find(({ number }) => shaOf(number) === sha)?.behind ?? 0 }),
    ],
    [/^pulls\/(\d+)$/, (id) => pullResponse(find(Number(id)))],
  ];
  const read = (path: string): unknown => {
    const { searchParams } = new URL(path, 'https://api.test');
    const size = Number(searchParams.get('per_page'));
    const start = (Number(searchParams.get('page')) - 1) * size;
    for (const [pattern, list] of lists) {
      const match = path.match(pattern);
      if (match) return list(Number(match[1])).slice(start, start + size);
    }
    for (const [pattern, answer] of single) {
      const match = path.match(pattern);
      if (match) return answer(match[1] ?? '');
    }
    return null;
  };

  const fetch = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const path = (input as string).replace('https://api.test/repos/o/r/', '');
    if (init?.method === 'GET') {
      const found = read(path);
      return Promise.resolve(Response.json(found, { status: found === null ? 404 : 200 }));
    }
    const write = `${init?.method} ${path} ${init?.body as string}`;
    writes.push(write);
    return Promise.resolve(new Response(null, { status: refuses.test(write) ? 403 : 204 }));
  };
  const wait = (milliseconds: number) => Promise.resolve(waits.push(milliseconds));
  const api = 'https://api.test';
  return { github: new GitHub({ repository: 'o/r', token: 't', api, fetch, wait }), writes, waits };
}
