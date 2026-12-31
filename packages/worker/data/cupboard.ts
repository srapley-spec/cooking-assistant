/** What was seen in the cupboard, from the copy of the data repository. */
import { validateCupboard, type Cupboard } from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { copiedFile } from './copy.ts';

export const CUPBOARD = 'config/cupboard.json';

/** Null with no list, or one with a mistake in it: the shopping then has everything to buy. */
export async function copiedCupboard(env: Env): Promise<Cupboard | null> {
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
