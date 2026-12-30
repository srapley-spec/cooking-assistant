import type { Face } from '@cooking-assistant/core';
import type { Env } from '../env.ts';

/** The picture a person has chosen, or null. */
export async function faceOf(env: Env, person: string): Promise<Face | null> {
  const row = await env.DB.prepare('SELECT face FROM faces WHERE person = ?')
    .bind(person)
    .first<{ face: Face }>();
  return row?.face ?? null;
}

/** Everyone's picture, by person. */
export async function allFaces(env: Env): Promise<Map<string, Face>> {
  const { results } = await env.DB.prepare('SELECT person, face FROM faces').all<{
    person: string;
    face: Face;
  }>();
  return new Map(results.map(({ person, face }) => [person, face]));
}

/** Gives people a picture. Whoever has chosen one keeps it. */
export async function fillFaces(
  env: Env,
  faces: readonly (readonly [string, Face])[],
): Promise<void> {
  if (faces.length === 0) return;
  const insert = env.DB.prepare('INSERT OR IGNORE INTO faces (person, face) VALUES (?, ?)');
  await env.DB.batch(faces.map(([person, face]) => insert.bind(person, face)));
}

export async function setFace(env: Env, person: string, face: Face): Promise<void> {
  await env.DB.prepare(
    'INSERT INTO faces (person, face) VALUES (?, ?) ON CONFLICT (person) DO UPDATE SET face = excluded.face',
  )
    .bind(person, face)
    .run();
}
