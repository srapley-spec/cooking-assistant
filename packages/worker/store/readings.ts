/** Which recipes are being read, or have been and wait as drafts, by what was sent. */
import type { Env } from '../env.ts';

/** What became of asking to read something: go ahead, wait for the first, or use its draft. */
export type Claim = { state: 'mine' } | { state: 'reading' } | { state: 'made'; draft: string };

/** A fingerprint of what was sent, so that nothing a person sent is kept twice. */
export async function readingKey(sent: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(sent));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Takes the reading if nobody has it. One that never finished, because the Worker was stopped,
 * is given up after `giveUpMs`, and so is one whose draft has gone.
 */
export async function claimReading(env: Env, key: string, giveUpMs: number): Promise<Claim> {
  const now = Date.now();
  const [, taken] = await env.DB.batch([
    env.DB.prepare(
      `DELETE FROM readings WHERE key = ?1 AND (
         (draft IS NULL AND started_at < ?2) OR
         (draft IS NOT NULL AND draft NOT IN (SELECT id FROM drafts)))`,
    ).bind(key, now - giveUpMs),
    env.DB.prepare('INSERT OR IGNORE INTO readings (key, started_at) VALUES (?, ?)').bind(key, now),
  ]);
  if ((taken?.meta.changes ?? 0) > 0) return { state: 'mine' };
  const row = await env.DB.prepare('SELECT draft FROM readings WHERE key = ?')
    .bind(key)
    .first<{ draft: string | null }>();
  return row?.draft ? { state: 'made', draft: row.draft } : { state: 'reading' };
}

export async function finishReading(env: Env, key: string, draft: string): Promise<void> {
  await env.DB.prepare('UPDATE readings SET draft = ? WHERE key = ?').bind(draft, key).run();
}

/** A reading that failed leaves nothing, so the same thing can be sent again at once. */
export async function dropReading(env: Env, key: string): Promise<void> {
  await env.DB.prepare('DELETE FROM readings WHERE key = ? AND draft IS NULL').bind(key).run();
}
