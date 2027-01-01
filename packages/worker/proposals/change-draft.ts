/**
 * The one way a draft is changed for a person, whoever worked the changes out: the assistant in the
 * app, or one they talk to by voice. Nothing here saves a recipe.
 */
import {
  MADE_UP,
  withoutUntrueClaims,
  withWaysThatWork,
  type Recipe,
  type RecipeMap,
  type Draft,
  type DraftContent,
  type HowMuchWanted,
  type Said,
} from '@cooking-assistant/core';
import type * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import type { Judged } from '../assistant/ask.ts';
import { judgeChanges, type valueChanges } from '../assistant/changes.ts';
import { flagsAfter } from '../assistant/draft-flags.ts';
import { whoItIsFor, type Eating } from '../assistant/eating.ts';
import { equipmentAtHome } from '../assistant/facts.ts';
import { isAboutNeeds, needsAfter } from '../assistant/made-to-be.ts';
import { everythingIn } from '../assistant/made-up.ts';
import { namesSomebody } from '../assistant/names-somebody.ts';
import { inDraft } from '../assistant/new-recipes.ts';
import { recipeProblems } from '../data/documents.ts';
import { library, type Library } from '../data/library.ts';
import type { Env } from '../env.ts';
import { addSaid, changeDraft as storeChange, getDraft, requireRevision } from '../store/drafts.ts';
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
  /** Made up, because no model was connected when it was written. */
  isExample: boolean;
  /** What the changes start from. */
  before: DraftContent;
  /** Who it was made for, as they are listed now. */
  eating: Eating;
  /** All of them, or everything that is wrong with any of them. Stores nothing. */
  judge: (changes: Changes, isExample?: boolean) => Judged<GoodChanges>;
  /** Puts them in the draft, with what was said. */
  keep: (good: GoodChanges, talk: Exchange) => Promise<void>;
  /** How much the person said it should make, when they asked for it. */
  howMuch?: HowMuchWanted | undefined;
  /** What was said before, oldest first. */
  said: Said[];
  /** Keeps what was said when nothing was changed. */
  keepSaid: (talk: Exchange) => Promise<void>;
}

export interface Exchange {
  /** What the person said. */
  asked: string;
  /** What the assistant said back. */
  answer?: string | undefined;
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

/** What can no longer be said of it is left out, such as that it is gluten-free. */
const onlyTrue = (recipe: Recipe, recipes: RecipeMap): Recipe =>
  withWaysThatWork(withoutUntrueClaims(recipe, recipes));

/** The same draft after the changes. */
const contentIn = ({ recipes }: Library, { recipe, parts }: DraftContent): DraftContent => ({
  recipe: onlyTrue(recipes[recipe.id] ?? recipe, recipes),
  parts: parts.map((part) => onlyTrue(recipes[part.id] ?? part, recipes)),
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
  const judged = judgeChanges(changes, judgeOne, (change) => ({ kind: 'recipe', ...change }), {
    from: 'app',
    isExample,
  });
  if (!judged.ok) return judged;
  return { ok: true as const, value: { changes: judged.value, after: contentIn(now, before) } };
}

/** What the person sees of each change, beside the draft. */
const inWords = ({ shown: { title, before, after }, reason }: NewProposal) => ({
  ...{ title, before, after },
  reason,
});

const asSaid = ({ asked, answer }: Exchange): Said[] => [
  { by: 'person', text: asked },
  ...(answer ? [{ by: 'assistant' as const, text: answer }] : []),
];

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
    isExample: stored.example ?? false,
    before,
    eating: await whoItIsFor(env, stored),
    judge: (changes, isExample = false) => judgeAll(before, books, changes, isExample),
    howMuch: stored.howMuch,
    said: stored.said ?? [],
    async keepSaid(talk) {
      // It changed at the same moment, so it is added to what is there now, unless nothing is.
      while (!(await addSaid(env, id, asSaid(talk)))) {
        if (!(await getDraft(env, id))) throw gone();
      }
    },
    async keep({ changes, after }, talk) {
      const eating = await whoItIsFor(env, stored);
      const { household } = eating;
      const names = namesSomebody(after, household);
      const isNew = ({ text }: { text: string }) => names.every((one) => one.text !== text);
      const known = { foodSafety: books.foodSafety, home: await equipmentAtHome(env) };
      const marked = flagsAfter(stored.flags, { before: stored, after }, known);
      // Only one made up here was made for anybody, so only it is held to what they cannot have.
      const isForUs = after.recipe.source.title === MADE_UP;
      const needs = isForUs ? needsAfter(everythingIn(after, books.recipes), eating) : [];
      const kept = marked.filter((flag) => isNew(flag) && !isAboutNeeds(flag));
      const flags = [...needs, ...kept, ...names];
      const changed = { asked: talk.asked, changes: changes.map(inWords) };
      const from = { revision: stored.revision, before };
      if (!(await storeChange(env, id, from, { ...after, flags, changed, said: asSaid(talk) }))) {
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
  { changes, revision, ...talk }: Exchange & { changes: Changes } & Pick<Start, 'revision'>,
): Promise<Omit<Draft, 'v'>> {
  const opened = await openDraft(env, id, { revision });
  const judged = opened.judge(changes);
  if (!judged.ok) {
    throw new ApiError('invalid', 'This change is not safe or does not fit.', judged.errors);
  }
  await opened.keep(judged.value, talk);
  const draft = await getDraft(env, id);
  if (!draft) throw gone();
  return draft;
}
