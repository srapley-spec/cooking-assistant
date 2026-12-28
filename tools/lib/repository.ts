/** What a check can see. Checks never touch git or the disk themselves, so tests can invent one. */

export type ChangeKind = 'added' | 'modified' | 'deleted';

export interface Change {
  path: string;
  kind: ChangeKind;
}

export interface Repository {
  /** Every file that is or would be committed. */
  files: string[];
  read(path: string): string;
  readBytes(path: string): Buffer;
  /** Files that differ from the base branch, including uncommitted ones. */
  changes: Change[];
  /** A file as it is on the base branch, or null if it is not there. */
  readBase(path: string): string | null;
  /** Commit messages since the base branch, then the pull request description. */
  messages: string[];
}

export interface Problem {
  path?: string;
  line?: number;
  message: string;
}

export type Check = (repository: Repository) => Problem[] | Promise<Problem[]>;

export function formatProblem({ path, line, message }: Problem): string {
  const place = [path, line].filter((part) => part !== undefined).join(':');
  return place ? `${place}  ${message}` : message;
}
