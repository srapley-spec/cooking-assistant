import type { Face } from '@cooking-assistant/core';
import type { Env } from '../env.ts';

/** The picture a person has chosen, or null. */
export async function faceOf(env: Env, person: string): Promise<Face | null> {
  const row = await env.DB.prepare('SELECT face FROM faces WHERE person = ?')
    .bind(person)
    .first<{ face: Face }>();
  return row?.face ?? null;
}

export async function setFace(env: Env, person: string, face: Face): Promise<void> {
  await env.DB.prepare(
    'INSERT INTO faces (person, face) VALUES (?, ?) ON CONFLICT (person) DO UPDATE SET face = excluded.face',
  )
    .bind(person, face)
    .run();
}
