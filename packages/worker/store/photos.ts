import type { FoodPhoto, Target } from '@cooking-assistant/core';
import type { Env } from '../env.ts';

export interface NewPhoto {
  /** Already cleaned of everything but the picture. */
  image: Uint8Array;
  target: Target;
  cook?: string | undefined;
  caption?: string | undefined;
}

interface Row {
  id: string;
  cook: string | null;
  level: Target['level'];
  target: string;
  caption: string | null;
}

export async function addPhoto(env: Env, { image, target, cook, caption }: NewPhoto) {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO photos (id, cook, level, target, caption, image, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, cook ?? null, target.level, target.id, caption ?? null, image, Date.now())
    .run();
  return id;
}

export async function getImage(env: Env, id: string): Promise<Uint8Array | null> {
  const row = await env.DB.prepare('SELECT image FROM photos WHERE id = ?')
    .bind(id)
    .first<{ image: number[] }>();
  return row && Uint8Array.from(row.image);
}

export const addressOf = (id: string): string => `/api/v1/photos/${id}`;

export async function photosOfCook(env: Env, cook: string): Promise<FoodPhoto[]> {
  const { results } = await env.DB.prepare(
    'SELECT id, cook, level, target, caption FROM photos WHERE cook = ? ORDER BY created_at, rowid',
  )
    .bind(cook)
    .all<Row>();
  return results.map(({ id, level, target, caption }) => ({
    ...{ id, url: addressOf(id), target: { level, id: target }, cook },
    ...(caption && { caption }),
  }));
}

export async function removePhoto(env: Env, id: string): Promise<boolean> {
  const { meta } = await env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(id).run();
  return meta.changes > 0;
}
