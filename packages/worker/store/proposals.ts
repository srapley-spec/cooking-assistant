import type { Proposal, ProposalStatus } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import type { Change, Origin, Shown } from '../proposals/types.ts';

export interface NewProposal extends Origin {
  change: Change;
  shown: Shown;
  /** The value it would replace, as text. Null when it replaces nothing. */
  was: string | null;
}

export interface StoredProposal extends NewProposal {
  id: string;
  status: Exclude<ProposalStatus, 'out-of-date'>;
  at: string;
}

interface Row {
  id: string;
  createdAt: number;
  status: StoredProposal['status'];
  origin: Proposal['from'];
  example: number;
  content: string;
}

const COLUMNS = 'id, created_at AS createdAt, status, origin, example, content';

const planOf = (change: Change) => (change.kind === 'meal' ? change.plan : null);
const cookOf = (change: Change) => ('cook' in change ? (change.cook ?? null) : null);

/** The recipe a change to a recipe was asked for on, or the one it changes if nobody said. */
const recipeOf = (change: Change) =>
  change.kind === 'recipe' ? (change.askedOf ?? change.recipe) : undefined;

function fromRow({ id, createdAt, status, origin, example, content }: Row): StoredProposal {
  const kept = JSON.parse(content) as Pick<NewProposal, 'change' | 'shown' | 'was' | 'reason'>;
  const at = new Date(createdAt).toISOString();
  return { ...kept, id, status, at, from: origin, isExample: example === 1 };
}

/** Stores several together, so an answer is kept whole or not at all. */
export async function addProposals(env: Env, added: NewProposal[]): Promise<StoredProposal[]> {
  const now = Date.now();
  const stored = added.map((proposal): StoredProposal => ({
    ...proposal,
    id: crypto.randomUUID(),
    status: 'waiting',
    at: new Date(now).toISOString(),
  }));
  const insert = env.DB.prepare(
    `INSERT INTO proposals (id, created_at, status, kind, origin, example, plan, cook, content)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  if (stored.length > 0) {
    await env.DB.batch(
      stored.map(({ id, status, change, shown, was, reason, from, isExample }) =>
        insert.bind(
          ...[id, now, status, change.kind, from, isExample ? 1 : 0],
          ...[planOf(change), cookOf(change)],
          JSON.stringify({ change, shown, was, reason }),
        ),
      ),
    );
  }
  return stored;
}

export async function getProposal(env: Env, id: string): Promise<StoredProposal | null> {
  const row = await env.DB.prepare(`SELECT ${COLUMNS} FROM proposals WHERE id = ?`)
    .bind(id)
    .first<Row>();
  return row && fromRow(row);
}

export interface ProposalFilter {
  plan?: string | null;
  cook?: string | null;
}

/** Everything about one meal or cook, settled or not; or, about neither, what is still waiting. */
export async function listProposals(
  env: Env,
  { plan = null, cook = null }: ProposalFilter,
): Promise<StoredProposal[]> {
  const { results } = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM proposals
     WHERE (?1 IS NULL OR plan = ?1) AND (?2 IS NULL OR cook = ?2)
       AND (?1 IS NOT NULL OR ?2 IS NOT NULL OR status = 'waiting')
     ORDER BY created_at, rowid`,
  )
    .bind(plan, cook)
    .all<Row>();
  return results.map(fromRow);
}

/** Every change to a recipe that is still waiting: asked for on it, or suggested for it elsewhere. */
export const waitingFor = async (env: Env, recipe: string): Promise<StoredProposal[]> =>
  (await listProposals(env, {})).filter(({ change }) => recipeOf(change) === recipe);

/** Answers how many were still waiting. */
export async function settleProposals(
  env: Env,
  ids: string[],
  status: 'accepted' | 'rejected',
): Promise<number> {
  if (ids.length === 0) return 0;
  const update = env.DB.prepare(
    "UPDATE proposals SET status = ? WHERE id = ? AND status = 'waiting'",
  );
  const results = await env.DB.batch(ids.map((id) => update.bind(status, id)));
  return results.reduce((settled, { meta }) => settled + meta.changes, 0);
}
