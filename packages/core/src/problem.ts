/** Something wrong with a piece of data: where, and what, in words a person can act on. */
export interface Problem {
  /** Property names, ids and positions joined by slashes. Empty for the whole document. */
  path: string;
  message: string;
}

export interface Checked {
  ok: boolean;
  errors: Problem[];
}

export interface Failed {
  ok: false;
  errors: Problem[];
}

export const checked = (errors: Problem[]): Checked => ({ ok: errors.length === 0, errors });

export const under = (path: string, errors: Problem[]): Problem[] =>
  errors.map((error) => ({ ...error, path: [path, error.path].filter(Boolean).join('/') }));
