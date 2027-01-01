/** Shows what a cook's public record would be, and commits it once somebody has seen that. */
import {
  validateCook,
  type CookRecord,
  type Debrief,
  type PublishChoice,
  type PublishRequest,
  type RecordPreview,
  type SavedCook,
  type UnpublishedCook,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { hash } from '../auth/tokens.ts';
import { copiedLibrary, library } from '../data/library.ts';
import { privacyProblems } from '../data/privacy.ts';
import { asFile, save } from '../data/save.ts';
import type { Env } from '../env.ts';
import { isDeleted } from '../store/cooks.ts';
import { feedbackOnCook } from '../store/feedback.ts';
import { getImage, photosOfCook } from '../store/photos.ts';
import {
  finishedAndUnpublished,
  isPublished,
  keptCooks,
  markPublished,
} from '../store/published-cooks.ts';
import { cookedHere, cookedMeal, nameOf } from './meal.ts';
import { cookRecord, photoFile } from './record.ts';

async function recordOf(env: Env, cook: string, choice: PublishChoice): Promise<CookRecord> {
  const { history, plan } = await cookedHere(env, cook);
  if (!plan) {
    throw new ApiError('conflict', 'This cook has no plan, so there is no record to publish.');
  }
  const photos = await photosOfCook(env, cook);
  if (choice.photos.some((id) => !photos.some((photo) => photo.id === id))) {
    throw new ApiError('invalid', 'One of those photos is not of this cook.');
  }
  const { menus } = await library(env);
  const feedback = await feedbackOnCook(env, cook);
  return cookRecord({ history, plan, name: nameOf(plan, menus), feedback, photos }, choice);
}

/** Refuses a record that must not be public, so the preview already shows what is wrong. */
export async function previewRecord(
  env: Env,
  cook: string,
  choice: PublishChoice,
): Promise<RecordPreview> {
  const record = await recordOf(env, cook, choice);
  const errors = [...validateCook(record).errors, ...privacyProblems(record)];
  if (errors.length === 0) return { record, fingerprint: await hash(JSON.stringify(record)) };
  throw new ApiError('invalid', 'This cannot be published as it is.', errors);
}

async function photoFiles(env: Env, record: CookRecord, ids: string[]) {
  const wanted = ids.filter((id) => record.photos?.some(({ file }) => file === photoFile(id)));
  const images = await Promise.all(wanted.map((id) => getImage(env, id)));
  return wanted.flatMap((id, index) => {
    const content = images[index];
    return content ? [{ path: `photos/${photoFile(id)}`, content }] : [];
  });
}

export async function publishCook(env: Env, cook: string, asked: PublishRequest): Promise<string> {
  const { history } = await cookedHere(env, cook);
  if (!history.finishedAt) throw new ApiError('conflict', 'This cook has not ended yet.');
  const { record, fingerprint } = await previewRecord(env, cook, asked);
  if (fingerprint !== asked.fingerprint) {
    throw new ApiError('conflict', 'This has changed since you looked at it. Look again first.');
  }
  const photos = await photoFiles(env, record, asked.photos);
  const commit = await save(env, () => ({
    summary: `Record cook: ${record.name ?? record.date}`,
    files: [asFile(`cooks/${cook}.json`, record), ...photos],
  }));
  await markPublished(env, cook, commit);
  return commit;
}

/** Cooks somebody may still want to talk over or publish. */
export async function unpublishedCooks(env: Env): Promise<UnpublishedCook[]> {
  const { menus } = await copiedLibrary(env);
  return (await finishedAndUnpublished(env)).map(({ id, finishedAt, plan }) => {
    const name = nameOf(plan, menus);
    return { id, finishedAt, ...(name && { name }) };
  });
}

/** Everything the debrief shows. It works from the copy, so it opens even with GitHub down. */
/** The meals that were cooked and kept, for the household's own history. */
export async function savedCooks(env: Env): Promise<SavedCook[]> {
  const { menus } = await copiedLibrary(env);
  return (await keptCooks(env)).map(({ id, finishedAt, plan }) => {
    const name = nameOf(plan, menus);
    return { id, date: plan?.date ?? finishedAt.slice(0, 10), finishedAt, ...(name && { name }) };
  });
}

export async function debriefOf(env: Env, cook: string) {
  if (await isDeleted(env, cook)) throw new ApiError('not-found', 'There is no such cook.');
  const meal = await cookedMeal(env, cook);
  const { date, menu, dishes, finished, gaps } = meal;
  const { menus } = await copiedLibrary(env);
  const about: Debrief['cook'] = {
    ...{ id: cook, name: nameOf(meal, menus) ?? '', date },
    ...(menu && { menu }),
    ...{ dishes, finished, published: meal.isRecord || (await isPublished(env, cook)) },
  };
  const photos = await photosOfCook(env, cook);
  return { cook: about, feedback: await feedbackOnCook(env, cook), photos, gaps };
}
