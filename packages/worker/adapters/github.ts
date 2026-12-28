/**
 * The data repository, through GitHub's Git database API (docs/interfaces.md section 7). That API
 * rather than the contents one, because it puts several files in one commit.
 */
import { ApiError } from '../api/api-error.ts';
import config from '../config/data-repository.json';
import type { Env } from '../env.ts';

export interface Head {
  commit: string;
  tree: string;
}

export interface StoredFile {
  path: string;
  blob: string;
}

export interface NewFile {
  path: string;
  /** Text, or the bytes of a photo. */
  content: string | Uint8Array;
}

/** Somebody else's commit got there first. */
export class MovedOn extends Error {}

const NOT_SET_UP = 'The recipe store is not set up yet.';
const NOT_ANSWERING = 'The recipe store is not answering. Try again in a minute.';

async function send(env: Env, method: string, path: string, body?: object): Promise<Response> {
  if (!env.DATA_REPOSITORY || !env.GITHUB_DATA_TOKEN) {
    throw new ApiError('unavailable', NOT_SET_UP);
  }
  try {
    return await fetch(`${config.api}/repos/${env.DATA_REPOSITORY}/git/${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${env.GITHUB_DATA_TOKEN}`,
        'User-Agent': 'cooking-assistant',
        'X-GitHub-Api-Version': config.apiVersion,
      },
      ...(body && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(config.timeoutSeconds * 1000),
    });
  } catch {
    throw new ApiError('unavailable', NOT_ANSWERING);
  }
}

async function ask<T>(env: Env, method: string, path: string, body?: object): Promise<T> {
  const response = await send(env, method, path, body);
  if (response.ok) return response.json<T>();
  console.warn('GitHub refused a request', method, path.split('/')[0], response.status);
  throw new ApiError('unavailable', NOT_ANSWERING);
}

export async function readHead(env: Env): Promise<Head> {
  const { object } = await ask<{ object: { sha: string } }>(
    env,
    'GET',
    `ref/heads/${config.branch}`,
  );
  const { tree } = await ask<{ tree: { sha: string } }>(env, 'GET', `commits/${object.sha}`);
  return { commit: object.sha, tree: tree.sha };
}

export async function listFiles(env: Env, { tree }: Head): Promise<StoredFile[]> {
  const listed = await ask<{
    tree: { path: string; type: string; sha: string }[];
    truncated: boolean;
  }>(env, 'GET', `trees/${tree}?recursive=1`);
  if (listed.truncated) throw new ApiError('unavailable', 'There are too many files to read.');
  return listed.tree
    .filter(({ type }) => type === 'blob')
    .map(({ path, sha }) => ({ path, blob: sha }));
}

export async function readText(env: Env, blob: string): Promise<string> {
  const { content } = await ask<{ content: string }>(env, 'GET', `blobs/${blob}`);
  const bytes = Uint8Array.from(atob(content.replaceAll('\n', '')), (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function treeEntry(env: Env, { path, content }: NewFile) {
  const entry = { path, mode: '100644', type: 'blob' };
  if (typeof content === 'string') return { ...entry, content };
  const { sha } = await ask<{ sha: string }>(env, 'POST', 'blobs', {
    content: toBase64(content),
    encoding: 'base64',
  });
  return { ...entry, sha };
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Adds one commit on top of `head`, or throws MovedOn if the branch is no longer there. */
export async function addCommit(
  env: Env,
  head: Head,
  files: NewFile[],
  message: string,
): Promise<string> {
  const entries = await Promise.all(files.map((file) => treeEntry(env, file)));
  const tree = await ask<{ sha: string }>(env, 'POST', 'trees', {
    base_tree: head.tree,
    tree: entries,
  });
  const commit = await ask<{ sha: string }>(env, 'POST', 'commits', {
    message,
    tree: tree.sha,
    parents: [head.commit],
  });
  const moved = await send(env, 'PATCH', `refs/heads/${config.branch}`, {
    sha: commit.sha,
    force: false,
  });
  if (moved.ok) return commit.sha;
  if (moved.status === 409 || moved.status === 422) throw new MovedOn();
  throw new ApiError('unavailable', NOT_ANSWERING);
}
