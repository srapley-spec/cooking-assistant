/** What is in the cupboard: the public list, with what the household has changed since. */
import {
  cupboardNow,
  keptCupboard,
  validateCupboard,
  type Cupboard,
  type KeptCupboard,
} from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { cupboardChanges } from '../store/cupboard.ts';
import { copiedFile } from './copy.ts';

export const CUPBOARD = 'config/cupboard.json';

/** Null with no list, or one with a mistake in it. */
export async function listedCupboard(env: Env): Promise<Cupboard | null> {
  const file = await copiedFile(env, CUPBOARD);
  if (!file) return null;
  try {
    const cupboard = JSON.parse(file.content) as Cupboard;
    if (validateCupboard(cupboard).ok) return cupboard;
  } catch {
    // Not JSON, which is one more mistake.
  }
  console.warn('Skipped the cupboard list, which has a mistake in it');
  return null;
}

/**
 * For everything that uses what is at home. Null when nothing was ever listed: the shopping then
 * has everything to buy.
 */
export const currentCupboard = async (env: Env): Promise<Cupboard | null> =>
  cupboardNow(...(await Promise.all([listedCupboard(env), cupboardChanges(env)])));

/** For the screen where it is kept up to date. */
export const cupboardToKeep = async (env: Env): Promise<KeptCupboard> =>
  keptCupboard(...(await Promise.all([listedCupboard(env), cupboardChanges(env)])));
