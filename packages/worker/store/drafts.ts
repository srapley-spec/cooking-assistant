import {
  withoutChecks,
  type DraftContent,
  type DraftFlag,
  type DraftSummary,
  type JpegImage,
} from '@cooking-assistant/core';
import type { Env } from '../env.ts';

/** What the draft was read from, so a person can check one against the other. */
export interface DraftSource {
  link?: string | undefined;
  text?: string | undefined;
  /** The person's own notes, which the assistant was told to work in. */
  notes?: string | undefined;
  images: JpegImage[];
}

export interface NewDraft extends DraftContent {
  flags: DraftFlag[];
  source: DraftSource;
  isExample: boolean;
}

interface Row {
  id: string;
  createdAt: number;
  example: number;
  content: string;
}

type Kept = Pick<NewDraft, 'recipe' | 'parts' | 'flags'> & { notes?: string };

/** Every draft is written by an assistant, so nothing in it has been checked by a person. */
export async function addDraft(env: Env, draft: NewDraft): Promise<string> {
  const id = crypto.randomUUID();
  const { flags, source, isExample } = draft;
  const recipe = withoutChecks(draft.recipe);
  const parts = draft.parts.map(withoutChecks);
  const content = JSON.stringify({ recipe, parts, flags, notes: source.notes });
  const addPhoto = env.DB.prepare(
    'INSERT INTO draft_photos (draft, position, type, image) VALUES (?, ?, ?, ?)',
  );
  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO drafts (id, created_at, example, content, link, text) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(
      ...[id, Date.now(), isExample ? 1 : 0, content],
      ...[source.link ?? null, source.text ?? null],
    ),
    ...source.images.map(({ type, data }, position) => addPhoto.bind(id, position, type, data)),
  ]);
  return id;
}

function summaryOf({ id, createdAt, example, content }: Row): DraftSummary {
  const { recipe, flags } = JSON.parse(content) as Kept;
  return {
    ...{ id, kind: 'recipe', summary: recipe.name, flags },
    at: new Date(createdAt).toISOString(),
    ...(example === 1 && { example: true }),
  };
}

export async function listDrafts(env: Env): Promise<DraftSummary[]> {
  const { results } = await env.DB.prepare(
    'SELECT id, created_at AS createdAt, example, content FROM drafts ORDER BY created_at, rowid',
  ).all<Row>();
  return results.map(summaryOf);
}

async function photosOf(env: Env, id: string): Promise<JpegImage[]> {
  const { results } = await env.DB.prepare(
    'SELECT type, image AS data FROM draft_photos WHERE draft = ? ORDER BY position',
  )
    .bind(id)
    .all<JpegImage>();
  return results;
}

export async function getDraft(env: Env, id: string) {
  const row = await env.DB.prepare(
    `SELECT id, created_at AS createdAt, example, content, link, text
     FROM drafts WHERE id = ?`,
  )
    .bind(id)
    .first<Row & { link: string | null; text: string | null }>();
  if (!row) return null;
  const { recipe, parts, notes } = JSON.parse(row.content) as Kept;
  const images = await photosOf(env, id);
  const source = {
    ...(row.link && { link: row.link }),
    ...(row.text && { text: row.text }),
    ...(notes && { notes }),
    ...(images.length > 0 && { image: images[0], images }),
  };
  return { ...summaryOf(row), recipe, parts, source };
}

/** Removes a draft that was confirmed or rejected, and with it what it was read from. */
export async function removeDraft(env: Env, id: string): Promise<boolean> {
  const [gone] = await env.DB.batch([
    env.DB.prepare('DELETE FROM drafts WHERE id = ?').bind(id),
    env.DB.prepare('DELETE FROM draft_photos WHERE draft = ?').bind(id),
    env.DB.prepare('DELETE FROM readings WHERE draft = ?').bind(id),
  ]);
  return (gone?.meta.changes ?? 0) > 0;
}
