/** What was asked of the assistant to be done in the background, and what came of it. */
import type { ApiErrorBody, AssistantJob, Work } from '@cooking-assistant/core';
import config from '../config/assistant.json';
import type { Env } from '../env.ts';

export type WorkProblem = ApiErrorBody['error'];
type Reply = Extract<Work, { state: 'done' }>['reply'];

interface Row {
  id: string;
  job: AssistantJob;
  asked: string;
  startedAt: number;
  finishedAt: number | null;
  reply: string | null;
  problem: string | null;
}

const COLUMNS =
  'id, job, asked, started_at AS startedAt, finished_at AS finishedAt, reply, problem';

/** Said of work whose object was stopped for good, so that nothing waits for ever. */
const LOST: WorkProblem = {
  code: 'unavailable',
  message: 'It was interrupted before it finished. Ask for it again.',
};

const { giveUpAfterSeconds, forgetAfterSeconds } = config.work;

function toWork(row: Row, now: number): Work {
  const { id, job, asked } = row;
  const base = { id, job, asked, at: new Date(row.startedAt).toISOString() };
  if (row.reply) return { ...base, state: 'done', reply: JSON.parse(row.reply) as Reply };
  if (row.problem) {
    return { ...base, state: 'failed', problem: JSON.parse(row.problem) as WorkProblem };
  }
  const isLost = now - row.startedAt > giveUpAfterSeconds * 1000;
  return isLost ? { ...base, state: 'failed', problem: LOST } : { ...base, state: 'working' };
}

export async function addWork(
  env: Env,
  work: { id: string; job: AssistantJob; asked: string; by: string },
): Promise<void> {
  const { id, job, asked, by } = work;
  await env.DB.prepare('INSERT INTO work (id, job, asked, by, started_at) VALUES (?, ?, ?, ?, ?)')
    .bind(id, job, asked, by, Date.now())
    .run();
}

/** Only work that is still being done takes an ending, so a second ending changes nothing. */
export async function endWork(
  env: Env,
  id: string,
  ended: { reply: Reply } | { problem: WorkProblem },
): Promise<void> {
  const reply = 'reply' in ended ? JSON.stringify(ended.reply) : null;
  const problem = 'problem' in ended ? JSON.stringify(ended.problem) : null;
  await env.DB.prepare(
    'UPDATE work SET finished_at = ?, reply = ?, problem = ? WHERE id = ? AND finished_at IS NULL',
  )
    .bind(Date.now(), reply, problem, id)
    .run();
}

export async function getWork(env: Env, id: string): Promise<Work | null> {
  const row = await env.DB.prepare(`SELECT ${COLUMNS} FROM work WHERE id = ?`)
    .bind(id)
    .first<Row>();
  return row ? toWork(row, Date.now()) : null;
}

/**
 * What is being done and what failed, oldest first. What was done is left out: it waits as a
 * draft or as proposed changes. Old rows are cleared on the way.
 */
export async function listUnfinished(env: Env): Promise<Work[]> {
  const now = Date.now();
  await env.DB.prepare('DELETE FROM work WHERE started_at < ?')
    .bind(now - forgetAfterSeconds * 1000)
    .run();
  const { results } = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM work WHERE reply IS NULL ORDER BY started_at, rowid`,
  ).all<Row>();
  return results.map((row) => toWork(row, now));
}

export async function removeWork(env: Env, id: string): Promise<boolean> {
  const gone = await env.DB.prepare('DELETE FROM work WHERE id = ?').bind(id).run();
  return gone.meta.changes > 0;
}
