/** The rules for every workflow in docs/stories/pipeline.md that a machine can check. */
import { matchesAny } from '../lib/globs.ts';
import type { Check, Problem } from '../lib/repository.ts';

const WORKFLOWS = ['.github/workflows/*.{yml,yaml}'];
/** Any way of reading a secret, apart from the token GitHub gives every run. */
const SECRET = /\bsecrets(?:\.(?!GITHUB_TOKEN\b)\w|\[)|\(\s*secrets\s*\)|\bsecrets:\s*inherit/;
const PINNED = /^[\w./-]+@[0-9a-f]{40}$/;

interface LineRule {
  pattern: RegExp;
  message: string;
  allows?: (value: string) => boolean;
}

const LINE_RULES: LineRule[] = [
  {
    pattern: /\bpull_request_target\b/,
    message: 'never pull_request_target: it hands secrets to a pull request',
  },
  { pattern: /\bself-hosted\b/, message: 'never a self-hosted runner on a public repository' },
  {
    pattern: /\buses:\s*['"]?([^\s'"]+)/,
    message: 'pin the action to a full commit',
    allows: (action) => PINNED.test(action) || action.startsWith('./'),
  },
];

function lineProblems(path: string, text: string): Problem[] {
  return text.split('\n').flatMap((line, index) =>
    LINE_RULES.flatMap(({ pattern, message, allows }): Problem[] => {
      const match = line.replace(/(^|\s)#.*$/, '').match(pattern);
      if (!match || allows?.(match[1] ?? '')) return [];
      return [{ path, line: index + 1, message }];
    }),
  );
}

function wholeFileProblems(path: string, text: string): Problem[] {
  const problems: Problem[] = [];
  if (!/^permissions:/m.test(text)) {
    problems.push({ path, message: 'state its permissions at the top of the file' });
  }
  const readsSecret = SECRET.test(text);
  if (readsSecret && /\bpull_request\b/.test(text)) {
    problems.push({ path, message: 'nothing that reads a secret runs on a pull request' });
  }
  if (readsSecret && !/^\s+environment:/m.test(text)) {
    problems.push({ path, message: 'a secret is read only from a protected environment' });
  }
  return problems;
}

export const workflowsCheck: Check = (repository) =>
  repository.files
    .filter((path) => matchesAny(path, WORKFLOWS))
    .flatMap((path) => {
      const text = repository.read(path);
      return [...lineProblems(path, text), ...wholeFileProblems(path, text)];
    });
