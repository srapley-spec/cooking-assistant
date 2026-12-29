import {
  withoutClaims,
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
  image?: JpegImage | undefined;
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

type Kept = Pick<NewDraft, 'recipe' | 'parts' | 'flags'>;

/** Every draft is written by an assistant, so what it says is free of an allergen is not kept. */
export async function addDraft(env: Env, draft: NewDraft): Promise<string> {
  const id = crypto.randomUUID();
  const { flags, source, isExample } = draft;
  const recipe = withoutClaims(draft.recipe);
  const parts = draft.parts.map(withoutClaims);
  await env.DB.prepare(
    `INSERT INTO drafts (id, created_at, example, content, link, text, image_type, image)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      ...[id, Date.now(), isExample ? 1 : 0, JSON.stringify({ recipe, parts, flags })],
      ...[source.link ?? null, source.text ?? null],
      ...[source.image?.type ?? null, source.image?.data ?? null],
    )
    .run();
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

export async function getDraft(env: Env, id: string) {
  const row = await env.DB.prepare(
    `SELECT id, created_at AS createdAt, example, content, link, text, image_type AS type, image
     FROM drafts WHERE id = ?`,
  )
    .bind(id)
    .first<
      Row & { link: string | null; text: string | null } & (
          { type: 'image/jpeg'; image: string } | { type: null; image: null }
        )
    >();
  if (!row) return null;
  const { recipe, parts } = JSON.parse(row.content) as Kept;
  const source = {
    ...(row.link && { link: row.link }),
    ...(row.text && { text: row.text }),
    ...(row.type && { image: { type: row.type, data: row.image } }),
  };
  return { ...summaryOf(row), recipe, parts, source };
}

/** Removes a draft that was confirmed or rejected, and with it what it was read from. */
export async function removeDraft(env: Env, id: string): Promise<boolean> {
  const { meta } = await env.DB.prepare('DELETE FROM drafts WHERE id = ?').bind(id).run();
  return meta.changes > 0;
}
