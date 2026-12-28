import { expect, test } from 'vitest';
import { inventRepository } from '../lib/invented-repository.ts';
import { workflowsCheck } from './workflows.ts';

const PATH = '.github/workflows/a.yml';
const check = (text: string) => workflowsCheck(inventRepository({ files: { [PATH]: text } }));
const good = `on: [push]
permissions:
  contents: read
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - uses: some/action@${'a'.repeat(40)} # v1.2.3
`;

test('a pinned, least-permission workflow passes', () => {
  expect(check(good)).toEqual([]);
});

test.each([
  ['a tag instead of a commit', good.replace(/@a+/, '@v1'), 'pin the action'],
  ['a short commit', good.replace(/@a+/, '@aaaaaaa'), 'pin the action'],
  ['no permissions', good.replace(/permissions:\n.*\n/, ''), 'permissions'],
  [
    'permissions for one job only',
    good.replace(/^permissions:\n {2}/m, '  permissions:\n    '),
    'permissions',
  ],
  ['pull_request_target', good.replace('push', 'pull_request_target'), 'never pull_request_target'],
  ['a self-hosted runner', good.replace('ubuntu-latest', '[self-hosted]'), 'self-hosted'],
  [
    'a secret outside an environment',
    `${good}    env: { T: "\${{ secrets.T }}" }\n`,
    'protected environment',
  ],
])('%s fails', (_, text, message) => {
  expect(check(text)).toEqual([
    expect.objectContaining({ message: expect.stringContaining(message) as string }),
  ]);
});

test.each(["secrets['T']", 'toJSON(secrets)'])('%s counts as reading a secret', (expression) => {
  expect(check(`${good}    env: { T: "\${{ ${expression} }}" }\n`)).toHaveLength(1);
});

test('the word in a comment is not a secret', () => {
  expect(check(`${good}# looks for secrets.\n`)).toEqual([]);
});

test('a secret never meets a pull request, but the built-in token may', () => {
  const secret = (name: string) =>
    good
      .replace('push', 'pull_request')
      .replace(
        '    steps:',
        `    environment: live\n    env: { T: "\${{ secrets.${name} }}" }\n    steps:`,
      );
  expect(check(secret('TOKEN'))).toHaveLength(1);
  expect(check(secret('GITHUB_TOKEN'))).toEqual([]);
});
