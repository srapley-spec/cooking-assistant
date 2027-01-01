/** What people said about a cook. Private unless they tick it when the cook is published. */
import type { Feedback, Target, Verdict } from '@cooking-assistant/core';
import type { Env } from '../env.ts';

/** A null target is a note about the cook as a whole. */
export type StoredFeedback = Omit<Feedback, 'target'> & { target: Target | null };

type Row = Omit<StoredFeedback, 'target' | 'at'> & {
  level: Target['level'] | null;
  target: string | null;
  createdAt: number;
};

const COLUMNS = 'id, cook, person AS "by", level, target, text, verdict, created_at AS createdAt';

/** What was said in a cook somebody deleted counts for nothing, unless the cook is put back. */
const KEPT = 'cook NOT IN (SELECT id FROM cooks WHERE deleted_at IS NOT NULL)';

const fromRow = ({ level, target, createdAt, ...row }: Row): StoredFeedback => ({
  ...row,
  target: level && target ? { level, id: target } : null,
  at: new Date(createdAt).toISOString(),
});

export interface NewFeedback {
  /** Give one when the same feedback could arrive twice: the second is then dropped. */
  id?: string;
  cook: string;
  by: string;
  target: Target | null;
  text: string;
  verdict: Verdict;
}

export async function addFeedback(
  env: Env,
  { id = crypto.randomUUID(), cook, by, target, text, verdict }: NewFeedback,
): Promise<void> {
  await env.DB.prepare(
    `INSERT OR IGNORE INTO feedback (id, cook, person, level, target, text, verdict, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, cook, by, target?.level ?? null, target?.id ?? null, text, verdict, Date.now())
    .run();
}

export async function feedbackOnCook(env: Env, cook: string): Promise<StoredFeedback[]> {
  const { results } = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM feedback WHERE cook = ? ORDER BY created_at, rowid`,
  )
    .bind(cook)
    .all<Row>();
  return results.map(fromRow);
}

/** Newest first. A recipe's feedback includes what was said about its steps, in any dish. */
export async function feedbackOn(env: Env, { level, id }: Target): Promise<StoredFeedback[]> {
  const { results } = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM feedback
     WHERE ${KEPT} AND ((level = ?1 AND target = ?2)
        OR (?1 = 'recipe' AND level = 'step' AND '/' || target GLOB '*/' || ?2 || '/*'))
     ORDER BY created_at DESC, rowid DESC`,
  )
    .bind(level, id)
    .all<Row>();
  return results.map(fromRow);
}

export async function allFeedback(env: Env): Promise<StoredFeedback[]> {
  const { results } = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM feedback WHERE ${KEPT} ORDER BY created_at DESC, rowid DESC`,
  ).all<Row>();
  return results.map(fromRow);
}
