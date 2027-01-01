import type { DishPhotos, FoodPhoto, Target } from '@cooking-assistant/core';
import type { Env } from '../env.ts';

export interface NewPhoto {
  /** Already cleaned of everything but the picture. */
  image: Uint8Array;
  /** The same picture, small enough to have many of in a list. */
  small?: Uint8Array | undefined;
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

export async function addPhoto(env: Env, { image, small, target, cook, caption }: NewPhoto) {
  const id = crypto.randomUUID();
  const whole = env.DB.prepare(
    `INSERT INTO photos (id, cook, level, target, caption, image, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, cook ?? null, target.level, target.id, caption ?? null, image, Date.now());
  const copy =
    small &&
    env.DB.prepare('INSERT INTO small_photos (photo, image) VALUES (?, ?)').bind(id, small);
  await env.DB.batch(copy ? [whole, copy] : [whole]);
  return id;
}

const IMAGE_OF = {
  whole: 'SELECT image FROM photos WHERE id = ?',
  small: 'SELECT image FROM small_photos WHERE photo = ?',
};
export type PhotoSize = keyof typeof IMAGE_OF;

async function readImage(env: Env, id: string, size: PhotoSize): Promise<Uint8Array | null> {
  const row = await env.DB.prepare(IMAGE_OF[size]).bind(id).first<{ image: number[] }>();
  return row && Uint8Array.from(row.image);
}

/** A photo with no small copy is given whole. */
export const getImage = async (env: Env, id: string, size: PhotoSize = 'whole') =>
  (await readImage(env, id, size)) ?? (size === 'small' ? readImage(env, id, 'whole') : null);

export const addressOf = (id: string): string => `/api/v1/photos/${id}`;
/** Where a photo is, whole and small. */
export const addressesOf = (id: string) => ({
  id,
  url: addressOf(id),
  small: `${addressOf(id)}?size=small`,
});

/** Every photo of a dish as a whole, by recipe, newest first. One from a deleted cook is left out. */
export async function photosOfDishes(env: Env): Promise<DishPhotos> {
  const { results } = await env.DB.prepare(
    `SELECT target, id FROM photos WHERE level = 'recipe'
       AND (cook IS NULL OR cook NOT IN (SELECT id FROM cooks WHERE deleted_at IS NOT NULL))
     ORDER BY target, created_at DESC, rowid DESC`,
  ).all<{ target: string; id: string }>();
  const byRecipe = Map.groupBy(results, ({ target }) => target);
  return Object.fromEntries(
    [...byRecipe].map(([recipe, rows]) => [recipe, rows.map(({ id }) => addressesOf(id))]),
  );
}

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
  const [removed] = await env.DB.batch([
    env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(id),
    env.DB.prepare('DELETE FROM small_photos WHERE photo = ?').bind(id),
  ]);
  return (removed?.meta.changes ?? 0) > 0;
}
