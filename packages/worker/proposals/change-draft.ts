/**
 * The one way a draft is changed for a person, whoever worked the changes out: the assistant in the
 * app, or one they talk to by voice. Nothing here saves a recipe.
 */
import { withWaysThatWork, type Draft, type DraftContent } from '@cooking-assistant/core';
import type * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import type { Judged } from '../assistant/ask.ts';
import { judgeChanges, type valueChanges } from '../assistant/changes.ts';
import { flagsAfter } from '../assistant/draft-flags.ts';
import { namesSomebody } from '../assistant/names-somebody.ts';
import { inDraft } from '../assistant/new-recipes.ts';
import { recipeProblems } from '../data/documents.ts';
import { library, type Library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { changeDraft as storeChange, getDraft, requireRevision } from '../store/drafts.ts';
import { getHousehold } from '../store/household.ts';
import type { NewProposal } from '../store/proposals.ts';
import { inTurn } from './judge.ts';
import type { ValueChange } from './types.ts';

type Changes = z.infer<typeof valueChanges>;

export interface GoodChanges {
  changes: NewProposal[];
  /** The draft as they leave it. */
  after: DraftContent;
}

export interface OpenedDraft {
  /** What the changes start from. */
  before: DraftContent;
  /** All of them, or everything that is wrong with any of them. Stores nothing. */
  judge: (changes: Changes, isExample?: boolean) => Judged<GoodChanges>;
  /** Puts them in the draft. `asked` is what the person said. */
  keep: (good: GoodChanges, asked: string) => Promise<void>;
}

interface Start {
  /** The revision the caller last saw. Refused if the draft has been changed since. */
  revision?: number | undefined;
  /** The draft as it stands on a screen, with what was corrected by hand. Otherwise as stored. */
  content?: DraftContent | undefined;
}

const gone = () =>
  new ApiError('not-found', 'This draft has been saved or thrown away, so it was not changed.');

/** The library as it would be with the draft saved, so that its changes are judged as any are. */
function withDraft(books: Library, { recipe, parts }: DraftContent): Library {
  const sent = Object.fromEntries([recipe, ...parts].map((one) => [one.id, one]));
  return { ...books, recipes: { ...books.recipes, ...sent } };
}

/** The same draft after the changes. A footnote they made untrue is left out. */
const contentIn = ({ recipes }: Library, { recipe, parts }: DraftContent): DraftContent => ({
  recipe: withWaysThatWork(recipes[recipe.id] ?? recipe),
  parts: parts.map((part) => withWaysThatWork(recipes[part.id] ?? part)),
});

function judgeAll(before: DraftContent, books: Library, changes: Changes, isExample: boolean) {
  const inside = new Set([before.recipe, ...before.parts].map(({ id }) => id));
  let now = withDraft(books, before);
  const judge = inTurn(now);
  const judgeOne = (change: ValueChange) => {
    if (!inside.has(change.recipe)) {
      return { ok: false as const, errors: [{ path: 'recipe', message: 'is not in this draft' }] };
    }
    const judged = judge(change);
    if (judged.ok) {
      now = { ...now, recipes: { ...now.recipes, [judged.after.id]: judged.after } };
    }
    return judged;
  };
  const judged = judgeChanges(
    changes,
    judgeOne,
    (change) => ({ kind: 'recipe', ...change }),
    { from: 'app', isExample },
  );
  if (!judged.ok) return judged;
  return { ok: true as const, value: { changes: judged.value, after: contentIn(now, before) } };
}

/** What the person sees of each change, beside the draft. */
const inWords = ({ shown: { title, before, after }, reason }: NewProposal) => ({
  ...{ title, before, after },
  reason,
});

/** Gets a draft ready to be changed, or says why it cannot be. */
export async function openDraft(
  env: Env,
  id: string,
  { revision, content }: Start = {},
): Promise<OpenedDraft> {
  const stored = await getDraft(env, id);
  if (!stored) throw gone();
  requireRevision(stored, revision);
  const { recipe, parts } = content ?? stored;
  const before = { recipe, parts };
  const books = await library(env);
  const errors = recipeProblems(inDraft(before), books);
  if (errors.length > 0) {
    throw new ApiError('invalid', 'Something in the draft has to be put right first.', errors);
  }
  return {
    before,
    judge: (changes, isExample = false) => judgeAll(before, books, changes, isExample),
    async keep({ changes, after }, asked) {
      const { household } = await getHousehold(env);
      const names = namesSomebody(after, household);
      const isNew = ({ text }: { text: string }) => names.every((one) => one.text !== text);
      const marked = flagsAfter(stored.flags, { before: stored, after }, books.foodSafety);
      const flags = [...marked.filter(isNew), ...names];
      const changed = { asked, changes: changes.map(inWords) };
      const from = { revision: stored.revision, before };
      if (!(await storeChange(env, id, from, { ...after, flags, changed }))) {
        if (!(await getDraft(env, id))) throw gone();
        requireRevision({ revision: stored.revision + 1 }, stored.revision);
      }
    },
  };
}

/** For changes that are worked out already. Answers with the draft as it now is. */
export async function applyToDraft(
  env: Env,
  id: string,
  { asked, changes, revision }: { asked: string; changes: Changes } & Pick<Start, 'revision'>,
): Promise<Omit<Draft, 'v'>> {
  const opened = await openDraft(env, id, { revision });
  const judged = opened.judge(changes);
  if (!judged.ok) {
    throw new ApiError('invalid', 'This change is not safe or does not fit.', judged.errors);
  }
  await opened.keep(judged.value, asked);
  const draft = await getDraft(env, id);
  if (!draft) throw gone();
  return draft;
}
