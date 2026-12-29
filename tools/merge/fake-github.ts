/** For tests: a GitHub that holds invented pull requests and records what it is asked to change. */
import { GitHub } from './github.ts';

export const shaOf = (number: number): string => String(number).repeat(40);

export interface FakePull {
  number: number;
  comments?: { body: string; user: { login: string } }[];
  /** Answers to one read after another; the last repeats. */
  mergeable?: (boolean | null)[];
  changedFiles?: number;
}

const PASSED = { id: 1, name: 'tests', status: 'completed', conclusion: 'success' };
const CHECK_RUNS = [
  { ...PASSED, app: { slug: 'github-actions' } },
  { ...PASSED, id: 2, conclusion: 'failure', app: { slug: 'someone-else' } },
];

const runOnMain = (conclusion: string, index: number) => ({
  ...PASSED,
  id: index + 1,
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

function pullResponse({ number, mergeable = [true], changedFiles = 1 }: FakePull) {
  return {
    number,
    title: 'A change',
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
  /** How each run of the check on main ended, oldest first. */
  mainConclusions?: string[];
}

export function fakeGitHub(
  pulls: FakePull[],
  { refuses = /^nothing$/, mainConclusions = ['success'] }: FakeAnswers = {},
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
  const read = (path: string): unknown => {
    const { searchParams } = new URL(path, 'https://api.test');
    const size = Number(searchParams.get('per_page'));
    const start = (Number(searchParams.get('page')) - 1) * size;
    for (const [pattern, list] of lists) {
      const match = path.match(pattern);
      if (match) return list(Number(match[1])).slice(start, start + size);
    }
    if (path.startsWith('commits/main/check-runs')) {
      return { check_runs: mainConclusions.map(runOnMain) };
    }
    if (path.includes('/check-runs')) return { check_runs: CHECK_RUNS };
    if (path.startsWith('collaborators/writer/')) return { permission: 'admin' };
    const single = /^pulls\/(\d+)$/.exec(path);
    return single ? pullResponse(find(Number(single[1]))) : null;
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
