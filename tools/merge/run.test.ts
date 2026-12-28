import { expect, test } from 'vitest';
import type { MergeRules } from './decide.ts';
import { GitHub } from './github.ts';
import { mergeFirstReady } from './run.ts';

const rules: MergeRules = {
  base: 'main',
  branchPrefixes: ['claude/'],
  neverMerges: [],
  requiredChecks: [{ name: 'tests', paths: ['**'] }],
  afterMerge: [
    { workflow: 'deploy.yml', paths: ['**'] },
    { workflow: 'phone.yml', paths: ['app/**'] },
  ],
};
const shaOf = (number: number) => String(number).repeat(40);

/** A GitHub that holds these open pull requests and records what it is asked to change. */
function fakeGitHub(pulls: number[], reviewed: number[]) {
  const writes: string[] = [];
  const passed = { id: 1, name: 'tests', status: 'completed', conclusion: 'success' };
  const forged = { ...passed, id: 2, conclusion: 'failure', app: { slug: 'someone-else' } };
  const pull = (number: number) => ({
    number,
    title: 'A change',
    draft: false,
    mergeable: true,
    changed_files: 1,
    head: { sha: shaOf(number), ref: 'claude/a', repo: { full_name: 'o/r' } },
    base: { ref: 'main' },
  });
  const answers: [RegExp, (number: number) => unknown][] = [
    [/^pulls\?/, () => pulls.map(pull)],
    [/^pulls\/(\d+)$/, pull],
    [/^pulls\/(\d+)\/files/, () => [{ filename: 'a.ts', previous_filename: 'old/a.ts' }]],
    [
      /check-runs/,
      () => ({ check_runs: [{ ...passed, app: { slug: 'github-actions' } }, forged] }),
    ],
    [
      /^issues\/(\d+)\/comments/,
      (number) =>
        reviewed.includes(number)
          ? [{ body: `9.1 PASS ${shaOf(number)}`, user: { login: 'writer' } }]
          : [{ body: `9.1 PASS ${shaOf(number)}`, user: { login: 'passer-by' } }],
    ],
    [/^collaborators\/writer\//, () => ({ permission: 'admin' })],
  ];
  const fetch = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const path = (input as string).replace('https://api.test/repos/o/r/', '');
    if (init?.method !== 'GET') {
      writes.push(`${init?.method} ${path} ${init?.body as string}`);
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    const found = answers.find(([pattern]) => pattern.test(path));
    if (!found) return Promise.resolve(new Response('{}', { status: 404 }));
    const number = Number(path.match(found[0])?.[1]);
    return Promise.resolve(Response.json(found[1](number)));
  };
  const github = new GitHub({ repository: 'o/r', token: 't', api: 'https://api.test', fetch });
  return { github, writes };
}

const reviewPaths = { exempt: [], neverExempt: [] };

test('the first ready pull request merges at the commit that was checked, and main is started', async () => {
  const { github, writes } = fakeGitHub([1, 2, 3], [2, 3]);
  const log = await mergeFirstReady(github, rules, reviewPaths);
  expect(log).toEqual([
    expect.stringContaining('#1: it needs an independent review'),
    '#2: merged',
  ]);
  const merges = writes.filter((write) => write.includes('/merge '));
  expect(merges).toEqual([`PUT pulls/2/merge {"merge_method":"squash","sha":"${shaOf(2)}"}`]);
  const started = writes.filter((write) => write.includes('/dispatches'));
  expect(started).toEqual(['POST actions/workflows/deploy.yml/dispatches {"ref":"main"}']);
});

test('a comment from someone who cannot write merges nothing', async () => {
  const { github, writes } = fakeGitHub([1], []);
  await mergeFirstReady(github, rules, reviewPaths);
  expect(writes).toEqual([expect.stringMatching(/^POST statuses\/1{40} .*"state":"pending"/)]);
});

test('a file moved out of a protected folder still counts as a change there', async () => {
  const { github, writes } = fakeGitHub([1], [1]);
  const log = await mergeFirstReady(github, { ...rules, neverMerges: ['old/**'] }, reviewPaths);
  expect(log).toEqual(['#1: it changes a workflow, which only Sam merges']);
  expect(writes.filter((write) => write.startsWith('PUT'))).toEqual([]);
});
