/** Finds lines such as `Docs: none — <reason>` in commit messages and the pull request description. */

const DASH = '(?:—|–|-)';

function lineMatches(messages: readonly string[], pattern: RegExp): RegExpMatchArray[] {
  return messages
    .flatMap((message) => message.split(/\r?\n/))
    .map((line) => line.trim().match(pattern))
    .filter((match) => match !== null);
}

/** True if someone wrote `<name>: none — <reason>`. A reason is required. */
export function isWaived(messages: readonly string[], name: string): boolean {
  return lineMatches(messages, new RegExp(`^${name}: none ${DASH} \\S.*$`, 'i')).length > 0;
}

/** The values given for `<name>: <value>`. */
export function valuesOf(messages: readonly string[], name: string): string[] {
  return lineMatches(messages, new RegExp(`^${name}: (\\S.*)$`, 'i')).map(([, value = '']) =>
    value.trim(),
  );
}

/** The ids whose removal is recorded as `<name>: <id> — Sam approved <date>`. */
export function approvedRemovals(messages: readonly string[], name: string): Set<string> {
  const pattern = new RegExp(`^${name}: (\\S.*?) ${DASH} Sam approved \\S.*$`, 'i');
  return new Set(lineMatches(messages, pattern).map(([, id = '']) => id));
}
