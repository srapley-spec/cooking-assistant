import {
  withoutChecks,
  type Coming,
  type DraftChanged,
  type DraftContent,
  type DraftFlag,
  type DraftSummary,
  type HowMuchWanted,
  type JpegImage,
  type Said,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import config from '../config/assistant.json';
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
  howMuch?: HowMuchWanted | undefined;
  isExample: boolean;
  /** Who it was made for, when somebody said. */
  eating?: Coming | undefined;
}

interface Row {
  id: string;
  createdAt: number;
  example: number;
  content: string;
}

type Written = Pick<NewDraft, 'recipe' | 'parts' | 'flags'>;
/** `before` is the draft as it was until the last change, so that the change can be taken back. */
type Kept = Written & {
  revision?: number;
  notes?: string;
  /** How much the person said it should make. It stays through every change. */
  howMuch?: HowMuchWanted;
  /** Who it was made for. It stays too. */
  eating?: Coming | undefined;
  /** What was said about it, oldest first. It goes when the draft does. */
  said?: Said[];
  changed?: DraftChanged;
  before?: Written;
};

const unchecked = ({ recipe, parts }: DraftContent): DraftContent => ({
  recipe: withoutChecks(recipe),
  parts: parts.map(withoutChecks),
});

/** Every draft is written by an assistant, so nothing in it has been checked by a person. */
export async function addDraft(env: Env, draft: NewDraft): Promise<string> {
  const id = crypto.randomUUID();
  const { flags, source, isExample, eating, howMuch } = draft;
  const asked = { eating, howMuch };
  const content = JSON.stringify({ ...unchecked(draft), flags, notes: source.notes, ...asked });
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

/** What was asked for and said, without what nobody said. */
const talkOf = ({ howMuch, said, changed, eating }: Kept) => ({
  ...(howMuch && { howMuch }),
  ...(said && { said }),
  ...(changed && { changed }),
  ...(eating && { eating }),
});

export async function getDraft(env: Env, id: string) {
  const row = await env.DB.prepare(
    `SELECT id, created_at AS createdAt, example, content, link, text
     FROM drafts WHERE id = ?`,
  )
    .bind(id)
    .first<Row & { link: string | null; text: string | null }>();
  if (!row) return null;
  const kept = JSON.parse(row.content) as Kept;
  const { recipe, parts, revision = 0, notes } = kept;
  const images = await photosOf(env, id);
  const source = {
    ...(row.link && { link: row.link }),
    ...(row.text && { text: row.text }),
    ...(notes && { notes }),
    ...(images.length > 0 && { image: images[0], images }),
  };
  return { ...summaryOf(row), revision, recipe, parts, source, ...talkOf(kept) };
}

/** `revision` is what the caller last saw. Without one, whatever is there now will do. */
export function requireRevision(draft: { revision: number }, revision: number | undefined): void {
  if (revision === undefined || revision === draft.revision) return;
  const message =
    'This draft has been changed somewhere else. Open it again to see it as it is now.';
  throw new ApiError('conflict', message, [{ path: 'revision', message: 'is not the latest' }]);
}

/** The newest of it, so that a long talk never costs more and more to carry on. */
const withSaid = (said: Said[] | undefined, more: Said[]): Said[] =>
  [...(said ?? []), ...more].slice(-config.maxDraftSaid);

/** Answers whether it was written: not if the draft has gone, or changed since it was read. */
async function rewrite(
  env: Env,
  id: string,
  to: (kept: Kept) => Kept | null,
  { revision, isNew = true }: { revision?: number; isNew?: boolean } = {},
): Promise<boolean> {
  const row = await env.DB.prepare('SELECT content FROM drafts WHERE id = ?')
    .bind(id)
    .first<Pick<Row, 'content'>>();
  if (!row) return false;
  const was = JSON.parse(row.content) as Kept;
  const { revision: now = 0 } = was;
  const kept = revision === undefined || revision === now ? to(was) : null;
  if (!kept) return false;
  // Only over what was read, so that two changes at once never mix.
  const { meta } = await env.DB.prepare(
    'UPDATE drafts SET content = ? WHERE id = ? AND content = ?',
  )
    .bind(JSON.stringify({ ...kept, revision: isNew ? now + 1 : now }), id, row.content)
    .run();
  return meta.changes > 0;
}

/**
 * Keeps a change somebody asked for. `from.before` is the draft as it stood on their screen, which
 * may not be how it was stored, and is what putting it back gives. Nobody has checked a changed
 * draft for an allergen, whatever was said of it before.
 */
export const changeDraft = (
  env: Env,
  id: string,
  from: { revision: number; before: DraftContent },
  { said, ...after }: Written & { changed: DraftChanged; said: Said[] },
): Promise<boolean> =>
  rewrite(
    env,
    id,
    (kept) => ({
      ...kept,
      ...after,
      ...unchecked(after),
      said: withSaid(kept.said, said),
      before: { ...unchecked(from.before), flags: kept.flags },
    }),
    { revision: from.revision },
  );

/** Keeps something that was said and changed nothing, so the draft on a screen is still the latest. */
export const addSaid = (env: Env, id: string, said: Said[]): Promise<boolean> =>
  rewrite(env, id, (kept) => ({ ...kept, said: withSaid(kept.said, said) }), { isNew: false });

const TOOK_BACK: Said = { by: 'person', text: 'I put your last change back as it was.' };

/** Takes the last change back. Answers false when there is no draft, or nothing to take back. */
export const putDraftBack = (env: Env, id: string, revision: number): Promise<boolean> =>
  rewrite(
    env,
    id,
    ({ before, notes, eating, howMuch, said }) =>
      before
        ? {
            ...before,
            ...(notes && { notes }),
            eating,
            ...(howMuch && { howMuch }),
            said: withSaid(said, [TOOK_BACK]),
          }
        : null,
    { revision },
  );

/** Removes a draft that was confirmed or rejected, and with it what it was read from. */
export async function removeDraft(env: Env, id: string): Promise<boolean> {
  const [gone] = await env.DB.batch([
    env.DB.prepare('DELETE FROM drafts WHERE id = ?').bind(id),
    env.DB.prepare('DELETE FROM draft_photos WHERE draft = ?').bind(id),
    env.DB.prepare('DELETE FROM readings WHERE draft = ?').bind(id),
  ]);
  return (gone?.meta.changes ?? 0) > 0;
}
