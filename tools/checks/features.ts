/** Rule 11.3: the tests that prove an agreed feature cannot quietly disappear. */
import type { Check, Problem, Repository } from '../lib/repository.ts';
import { approvedRemovals } from '../lib/trailers.ts';

const TABLE = 'docs/features.md';
/** One file for each feature, so that two pull requests for two features never meet. */
const FOLDER = 'tests/features/';
const README = `${FOLDER}README.md`;
const FILE = /^tests\/features\/(F\d+)\.md$/;
const REMOVAL = 'Removes feature';
const NO_ID = '—';

interface Feature {
  id: string;
  name: string;
  tests: string[];
  path: string;
}

type Read = (path: string) => string | null;

const testsIn = (text: string): string[] =>
  [...text.matchAll(/`([^`]+)`/g)].map(([, test = '']) => test);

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
      tests: testsIn(tests),
      path: TABLE,
    }));
}

/** The file of one feature is `# F1: name`, `Asked for: who, when`, then a list of its tests. */
function readFeature(path: string, text: string): Feature {
  const [heading = '', ...rest] = text.split('\n');
  const id = FILE.exec(path)?.[1] ?? '';
  const name = heading.startsWith(`# ${id}: `) ? heading.slice(id.length + 4) : '';
  const tests = testsIn(rest.filter((line) => line.startsWith('- ')).join('\n'));
  return { id, name, tests, path };
}

const isFeature = (path: string): boolean => FILE.test(path);

function unreadable(repository: Repository): Problem[] {
  const files = repository.files.filter((path) => path.startsWith(FOLDER) && path !== README);
  return files.flatMap((path): Problem[] => {
    if (!isFeature(path)) return [{ path, message: 'is not named after a feature, as `F1.md`' }];
    const text = repository.read(path);
    const { name, tests } = readFeature(path, text);
    if (!name || !/^Asked for: \S/m.test(text))
      return [
        { path, message: 'needs `# <id>: <name>` as its first line, and `Asked for: <who>`' },
      ];
    // A test written any other way would be left out without a word, and nothing would protect it.
    return testsIn(text.slice(text.indexOf('\n')))
      .filter((test) => !tests.includes(test))
      .map((test) => ({ path, message: `\`${test}\` must be on one line that starts with "- "` }));
  });
}

/** Everything registered, wherever it is written. A feature may be in the table and in a file. */
function registered(paths: string[], read: Read): Feature[] {
  const inFiles = paths.filter(isFeature).flatMap((path) => {
    const text = read(path);
    return text === null ? [] : [readFeature(path, text)];
  });
  return [...parseRegister(read(TABLE) ?? ''), ...inFiles];
}

const keyOf = ({ id, name }: Feature): string => (id === NO_ID ? name : id);

function missingTests(repository: Repository, features: Feature[]): Problem[] {
  return features.flatMap((feature) =>
    feature.tests.flatMap((test): Problem[] => {
      const [path = '', name] = test.split('#');
      const exists = repository.files.includes(path);
      if (exists && (name === undefined || repository.read(path).includes(name))) return [];
      return [
        { path: feature.path, message: `${keyOf(feature)}: the test ${test} does not exist` },
      ];
    }),
  );
}

function removedProof(before: Feature[], after: Feature[], approved: Set<string>): Problem[] {
  /** A feature that had no id is known by its name, also once it has been given one. */
  const nowOf = ({ id, name }: Feature): Feature[] =>
    after.filter((feature) => (id === NO_ID ? feature.name === name : feature.id === id));
  return before
    .filter((feature) => !approved.has(keyOf(feature)))
    .flatMap((feature) => {
      const current = nowOf(feature);
      const lost = feature.tests.filter(
        (test) => !current.some(({ tests }) => tests.includes(test)),
      );
      const messages = current.length
        ? lost.map((test) => `${keyOf(feature)} no longer lists ${test}`)
        : [`${keyOf(feature)} was removed from the register`];
      return messages.map((message) => ({ path: feature.path, message }));
    });
}

export const featuresCheck: Check = (repository) => {
  const { files, changes, messages } = repository;
  const readNow: Read = (path) => (files.includes(path) ? repository.read(path) : null);
  const features = registered(files, readNow);
  if (features.length === 0) return [{ path: TABLE, message: 'no feature is registered' }];
  // A file that has since been deleted is only among the changes.
  const paths = [...new Set([...files, ...changes.map(({ path }) => path)])];
  const before = registered(paths, (path) => repository.readBase(path));
  const approved = approvedRemovals(messages, REMOVAL);
  return [
    ...unreadable(repository),
    ...missingTests(repository, features),
    ...removedProof(before, features, approved),
  ];
};
