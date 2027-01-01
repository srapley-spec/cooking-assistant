/**
 * What the month's earlier runs cost. Each run leaves an artifact whose name ends in its cost, so
 * the record needs no download and no place to write: a run that left none is counted at the
 * ceiling (budget.ts).
 */
import type { Earlier } from './budget.ts';

export interface Run {
  id: number;
  /** `skipped` is a run whose job never began, so it spent nothing. */
  conclusion: string | null;
}

/**
 * The cost in a run's artifact names, or null if none of them is a readable cost. Several are
 * added up: a run that was started again leaves one for each attempt.
 */
export function costIn(names: string[], prefix: string): number | null {
  const costs = names
    .filter((name) => name.startsWith(prefix) && name.length > prefix.length)
    .map((name) => Number(name.slice(prefix.length)))
    .filter((cost) => Number.isFinite(cost) && cost >= 0);
  return costs.length > 0 ? costs.reduce((sum, cost) => sum + cost, 0) : null;
}

/** The first moment of the month of `now`, in UTC, as GitHub's search takes it. */
export const monthStart = (now: Date): string => `${now.toISOString().slice(0, 7)}-01T00:00:00Z`;

/**
 * Every other run of the month, with what it cost. A run that ended as skipped spent nothing,
 * unless it left a cost: an earlier attempt of it may have spent before a later one was skipped.
 */
export async function earlierCosts(
  runs: Run[],
  thisRun: number,
  artifactNamesOf: (run: number) => Promise<string[]>,
  prefix: string,
): Promise<Earlier> {
  const others = runs.filter(({ id }) => id !== thisRun);
  return Promise.all(
    others.map(async ({ id, conclusion }) => {
      const cost = costIn(await artifactNamesOf(id), prefix);
      return conclusion === 'skipped' ? (cost ?? 0) : cost;
    }),
  );
}

const PAGE = 100;

/** Reads GitHub with the workflow's own token. Every page is read: a missed run is missed money. */
export function gitHubLedger(repository: string, token: string) {
  const get = async <T>(path: string): Promise<T> => {
    const response = await fetch(`https://api.github.com/repos/${repository}/${path}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
    return (await response.json()) as T;
  };
  const pages = async <T>(path: string, key: string): Promise<T[]> => {
    const all: T[] = [];
    for (let page = 1; ; page += 1) {
      const body = await get<Record<string, T[]>>(`${path}per_page=${PAGE}&page=${page}`);
      const items = body[key] ?? [];
      all.push(...items);
      if (items.length < PAGE) return all;
    }
  };
  return {
    runsSince: (workflow: string, since: string): Promise<Run[]> =>
      pages<Run>(`actions/workflows/${workflow}/runs?created=%3E%3D${since}&`, 'workflow_runs'),
    artifactNamesOf: async (run: number): Promise<string[]> =>
      (await pages<{ name: string }>(`actions/runs/${run}/artifacts?`, 'artifacts')).map(
        ({ name }) => name,
      ),
  };
}
