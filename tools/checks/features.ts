/** Rule 11.3: the tests that prove an agreed feature cannot quietly disappear. */
import type { Check, Problem, Repository } from '../lib/repository.ts';
import { approvedRemovals } from '../lib/trailers.ts';

const REGISTER = 'docs/features.md';
const REMOVAL = 'Removes feature';
const NO_ID = '—';

interface Feature {
  id: string;
  name: string;
  tests: string[];
}

/** A row is `| id | feature | asked for | tests |`, with each test as `path` or `path#test name`. */
export function parseRegister(markdown: string): Feature[] {
  return markdown
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .map((line) => line.split('|').map((cell) => cell.trim()))
    .filter(([, id = '']) => id !== 'Id' && !/^-+$/.test(id))
    .map(([, id = '', name = '', , tests = '']) => ({
      id,
      name,
      tests: [...tests.matchAll(/`([^`]+)`/g)].map(([, test = '']) => test),
    }));
}

const keyOf = ({ id, name }: Feature): string => (id === NO_ID ? name : id);

function missingTests(repository: Repository, features: Feature[]): Problem[] {
  return features.flatMap((feature) =>
    feature.tests.flatMap((test): Problem[] => {
      const [path = '', name] = test.split('#');
      const exists = repository.files.includes(path);
      if (exists && (name === undefined || repository.read(path).includes(name))) return [];
      return [{ path: REGISTER, message: `${keyOf(feature)}: the test ${test} does not exist` }];
    }),
  );
}

function removedProof(before: Feature[], after: Feature[], approved: Set<string>): Problem[] {
  const now = new Map(after.map((feature) => [keyOf(feature), feature]));
  return before
    .filter((feature) => !approved.has(keyOf(feature)))
    .flatMap((feature) => {
      const current = now.get(keyOf(feature));
      const lost = feature.tests.filter((test) => !current?.tests.includes(test));
      const messages = current
        ? lost.map((test) => `${keyOf(feature)} no longer lists ${test}`)
        : [`${keyOf(feature)} was removed from the register`];
      return messages.map((message) => ({ path: REGISTER, message }));
    });
}

export const featuresCheck: Check = (repository) => {
  if (!repository.files.includes(REGISTER)) return [{ path: REGISTER, message: 'is missing' }];
  const features = parseRegister(repository.read(REGISTER));
  const before = parseRegister(repository.readBase(REGISTER) ?? '');
  const approved = approvedRemovals(repository.messages, REMOVAL);
  return [...missingTests(repository, features), ...removedProof(before, features, approved)];
};
