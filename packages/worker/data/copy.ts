/** The Worker's own copy of the data repository's text files, and how it is kept up to date. */
import type { CookRecord } from '@cooking-assistant/core';
import {
  listFiles,
  readHead,
  readText,
  type Head,
  type NewFile,
  type StoredFile,
} from '../adapters/github.ts';
import { ApiError } from '../api/api-error.ts';
import config from '../config/data-repository.json';
import type { Env } from '../env.ts';

type RecordedStep = Pick<CookRecord['steps'][number], 'id' | 'status'>;

export interface CopiedFile extends StoredFile {
  /** A commit at which the file had this content. */
  commit: string;
  content: string;
}

const isCopied = (path: string) => /^(recipes|menus|config|cooks)\/[a-z0-9-]+\.json$/.test(path);

const COLUMNS = 'path, blob, commit_id AS "commit", content';

/** All but the cook records, which are long, only ever grow in number, and are read one at a time. */
export async function copiedFiles(env: Env): Promise<CopiedFile[]> {
  const { results } = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM data_files WHERE path NOT LIKE 'cooks/%' ORDER BY path`,
  ).all<CopiedFile>();
  return results;
}

export async function copiedFile(env: Env, path: string): Promise<CopiedFile | null> {
  return env.DB.prepare(`SELECT ${COLUMNS} FROM data_files WHERE path = ?`)
    .bind(path)
    .first<CopiedFile>();
}

/**
 * The steps in the records of meals the app did not run, picked out by the database because records
 * are long. The app marks what was cooked in its own cooks as each one ends. A record can be written
 * by hand, so whatever in it is not a step is left out.
 */
export async function stepsWrittenUp(env: Env): Promise<RecordedStep[]> {
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT json_extract(file.content, step.fullkey || '.id') AS id,
       json_extract(file.content, step.fullkey || '.status') AS status
     FROM data_files AS file,
       json_each(CASE WHEN json_valid(file.content) THEN file.content ELSE '{}' END, '$.steps') AS step
     WHERE file.path LIKE 'cooks/%'
       AND file.path NOT IN (SELECT 'cooks/' || id || '.json' FROM cooks)`,
  ).all<{ id: unknown; status: unknown }>();
  return results.filter((step): step is RecordedStep => typeof step.id === 'string');
}

async function copiedNames(env: Env): Promise<StoredFile[]> {
  const { results } = await env.DB.prepare('SELECT path, blob FROM data_files').all<StoredFile>();
  return results;
}

const keepFile = (env: Env, { path, blob, commit, content }: CopiedFile) =>
  env.DB.prepare(
    'INSERT OR REPLACE INTO data_files (path, blob, commit_id, content) VALUES (?, ?, ?, ?)',
  ).bind(path, blob, commit, content);

const keepHead = (env: Env, commit: string, now: number) =>
  env.DB.prepare(
    'INSERT OR REPLACE INTO data_head (id, commit_id, checked_at) VALUES (1, ?, ?)',
  ).bind(commit, now);

const copiedHead = (env: Env) =>
  env.DB.prepare('SELECT commit_id AS "commit", checked_at AS checkedAt FROM data_head').first<{
    commit: string;
    checkedAt: number;
  }>();

/** Brings in every file that differs. A first read too big for one request finishes on the next. */
async function bringIn(env: Env, head: Head, now: number) {
  const known = new Map((await copiedNames(env)).map(({ path, blob }) => [path, blob]));
  const wanted = (await listFiles(env, head)).filter(({ path }) => isCopied(path));
  const present = new Set(wanted.map(({ path }) => path));
  const changed = wanted.filter(({ path, blob }) => known.get(path) !== blob);
  const batch = changed.slice(0, config.maxFilesPerRead);
  const files = await Promise.all(
    batch.map(async (file) => ({
      ...file,
      commit: head.commit,
      content: await readText(env, file.blob),
    })),
  );
  const isWhole = batch.length === changed.length;
  const gone = [...known.keys()].filter((path) => !present.has(path));
  const statements = [
    ...files.map((file) => keepFile(env, file)),
    ...gone.map((path) => env.DB.prepare('DELETE FROM data_files WHERE path = ?').bind(path)),
    ...(isWhole ? [keepHead(env, head.commit, now)] : []),
  ];
  if (statements.length > 0) await env.DB.batch(statements);
  if (!isWhole) throw new ApiError('unavailable', 'Still loading the recipes. Try again.');
}

/** Makes the copy match the repository now, and says where that is. */
export async function matchRepository(env: Env, now = Date.now()): Promise<Head> {
  const head = await readHead(env);
  const copied = await copiedHead(env);
  if (copied?.commit === head.commit) await keepHead(env, head.commit, now).run();
  else await bringIn(env, head, now);
  return head;
}

/**
 * Checks for changes made elsewhere, now and then. If GitHub is not answering, a copy that was
 * whole once is better than nothing, so a cook never stops because of it.
 */
export async function keepCopyFresh(env: Env, now = Date.now()): Promise<void> {
  const copied = await copiedHead(env);
  if (copied && now - copied.checkedAt < config.checkEverySeconds * 1000) return;
  try {
    await matchRepository(env, now);
  } catch (thrown) {
    if (!copied) throw thrown;
    console.warn('Reading recipes from the copy, because the repository could not be read');
  }
}

/** Git's name for a file's contents, worked out as Git does. */
export async function blobName(bytes: Uint8Array): Promise<string> {
  const header = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const digest = await crypto.subtle.digest('SHA-1', new Uint8Array([...header, ...bytes]));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Records our own commit, so what was just saved can be read at once. */
export async function keepCommitted(env: Env, commit: string, files: NewFile[]): Promise<void> {
  const texts = files.flatMap(({ path, content }) =>
    typeof content === 'string' && isCopied(path) ? [{ path, content }] : [],
  );
  const copies = await Promise.all(
    texts.map(async (file) => ({
      ...file,
      commit,
      blob: await blobName(new TextEncoder().encode(file.content)),
    })),
  );
  await env.DB.batch([
    ...copies.map((file) => keepFile(env, file)),
    keepHead(env, commit, Date.now()),
  ]);
}
