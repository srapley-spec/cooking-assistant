/** The public record of a cook, for a meal that was never cooked in the app itself. */
import { validateCook, type CookRecord } from '@cooking-assistant/core';
import { copiedFile, keepCopyFresh } from '../data/copy.ts';
import type { Env } from '../env.ts';

function read(content: string): unknown {
  try {
    return JSON.parse(content);
  } catch {
    return undefined;
  }
}

/** Null when there is none, or when somebody has written one that cannot be relied on. */
export async function recordedCook(env: Env, id: string): Promise<CookRecord | null> {
  await keepCopyFresh(env);
  const file = await copiedFile(env, `cooks/${id}.json`);
  if (!file) return null;
  const record = read(file.content);
  if (validateCook(record).ok) return record as CookRecord;
  console.warn('Skipped a cook record with a mistake in it', file.path);
  return null;
}
