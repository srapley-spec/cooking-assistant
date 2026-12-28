import { validateKitchen, type Kitchen, type SavedKitchen } from '@cooking-assistant/core';
import { refuseProblems } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { getDocument, saveDocument } from './private-documents.ts';

export async function getKitchen(env: Env): Promise<SavedKitchen> {
  const { revision, body } = await getDocument<Kitchen>(env, 'kitchen');
  return { revision, kitchen: body };
}

export async function saveKitchen(
  env: Env,
  kitchen: unknown,
  revision: number,
): Promise<SavedKitchen> {
  refuseProblems('The kitchen list is not right yet.', validateKitchen(kitchen).errors);
  const body = kitchen as Kitchen;
  return { revision: await saveDocument(env, 'kitchen', { revision, body }), kitchen: body };
}
