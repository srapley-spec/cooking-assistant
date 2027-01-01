import { BACKGROUND_JOBS } from '@cooking-assistant/core';
import { configuredModel } from '../assistant/model.ts';
import { runJob, type AskedJob } from '../assistant/run.ts';
import { inFewWords } from '../assistant/in-few-words.ts';
import config from '../config/assistant.json';
import { inDraft } from '../assistant/new-recipes.ts';
import { recipeChange } from '../data/documents.ts';
import { save } from '../data/save.ts';
import { asSaved } from '../data/untested.ts';
import { acceptAsNew, acceptProposal, acceptTogether } from '../proposals/accept.ts';
import { showProposals } from '../proposals/show.ts';
import {
  getDraft,
  listDrafts,
  putDraftBack,
  removeDraft,
  requireRevision,
} from '../store/drafts.ts';
import { monthSoFar } from '../store/model-usage.ts';
import { addWork, getWork, listUnfinished, removeWork } from '../store/work.ts';
import {
  getProposal,
  listProposals,
  settleProposals,
  waitingFor,
  type StoredProposal,
} from '../store/proposals.ts';
import type { Env } from '../env.ts';
import { ApiError } from './api-error.ts';
import * as shapes from './assistant-shapes.ts';
import { json, noContent } from './respond.ts';
import { route } from './route.ts';

const noDraft = () => new ApiError('not-found', 'There is no such draft.');
/** Nothing made up is kept: a recipe would be public, and a meal or a note would be wrong. */
const onlyAnExample = () =>
  new ApiError(
    'conflict',
    'This is an example and cannot be saved. No assistant is connected yet.',
  );
const noProposal = () => new ApiError('not-found', 'There is no such proposal.');

const draftRoutes = [
  route({
    method: 'GET',
    path: '/drafts',
    access: 'device',
    handle: async ({ env }) => json({ drafts: await listDrafts(env) }),
  }),
  route({
    method: 'GET',
    path: '/drafts/:id',
    access: 'device',
    async handle({ env, param }) {
      const draft = await getDraft(env, param('id'));
      if (!draft) throw noDraft();
      return json(draft);
    },
  }),
  route({
    method: 'POST',
    path: '/drafts/:id/confirm',
    access: 'device',
    shape: shapes.draft,
    async handle({ env, param, body }) {
      const draft = await getDraft(env, param('id'));
      if (!draft) throw noDraft();
      if (draft.example) throw onlyAnExample();
      requireRevision(draft, body.revision);
      const commit = await save(env, (library) =>
        recipeChange(library, inDraft(asSaved(draft, body)), 'new'),
      );
      await removeDraft(env, param('id'));
      return json({ id: body.recipe.id, commit }, 201);
    },
  }),
  route({
    method: 'POST',
    path: '/drafts/:id/put-back',
    access: 'device',
    shape: shapes.putBack,
    async handle({ env, param, body }) {
      const draft = await getDraft(env, param('id'));
      if (!draft) throw noDraft();
      requireRevision(draft, body.revision);
      if (!(await putDraftBack(env, param('id'), draft.revision))) {
        throw new ApiError('conflict', 'There is no change to take back.');
      }
      return noContent();
    },
  }),
  route({
    method: 'POST',
    path: '/drafts/:id/reject',
    access: 'device',
    async handle({ env, param }) {
      if (!(await removeDraft(env, param('id')))) throw noDraft();
      return noContent();
    },
  }),
];

/** Those of the waiting proposals that a person has said yes to, or a refusal if one is not there. */
async function agreedTo(env: Env, ids: string[]): Promise<StoredProposal[]> {
  const agreed = (await listProposals(env, {})).filter(({ id }) => ids.includes(id));
  if (agreed.length < new Set(ids).size) {
    throw new ApiError('conflict', 'One of these has already been answered.');
  }
  if (agreed.some(({ isExample }) => isExample)) throw onlyAnExample();
  return agreed;
}

const proposalRoutes = [
  route({
    method: 'GET',
    path: '/proposals',
    access: 'device',
    async handle({ env, request }) {
      const { searchParams } = new URL(request.url);
      const about = { plan: searchParams.get('plan'), cook: searchParams.get('cook') };
      const recipe = searchParams.get('recipe');
      const found = recipe ? await waitingFor(env, recipe) : await listProposals(env, about);
      return json({ proposals: await showProposals(env, found) });
    },
  }),
  route({
    method: 'POST',
    path: '/proposals/accept',
    access: 'device',
    shape: shapes.together,
    async handle({ env, body }) {
      await acceptTogether(env, await agreedTo(env, body.ids));
      return noContent();
    },
  }),
  route({
    method: 'POST',
    path: '/proposals/accept-as-new',
    access: 'device',
    shape: shapes.asNew,
    async handle({ env, body }) {
      const agreed = await agreedTo(env, body.ids);
      return json(await acceptAsNew(env, agreed, body), 201);
    },
  }),
  route({
    method: 'POST',
    path: '/proposals/:id/accept',
    access: 'device',
    async handle({ env, param }) {
      const proposal = await getProposal(env, param('id'));
      if (!proposal) throw noProposal();
      if (proposal.isExample) throw onlyAnExample();
      await acceptProposal(env, proposal);
      return noContent();
    },
  }),
  route({
    method: 'POST',
    path: '/proposals/:id/reject',
    access: 'device',
    async handle({ env, param }) {
      if ((await settleProposals(env, [param('id')], 'rejected')) === 0) throw noProposal();
      return noContent();
    },
  }),
];

const ACCEPTED = 202;
const noWork = () => new ApiError('not-found', 'There is no such piece of work.');

/**
 * A job that takes minutes is done away from this request when the caller says it will come
 * back for the answer. The answer is then the id to ask about, or null to do it here and now.
 */
async function inBackground(
  env: Env,
  request: Request,
  asked: AskedJob,
  by: string,
): Promise<string | null> {
  const willComeBack = request.headers.get('Prefer') === 'respond-async';
  const isLong = (BACKGROUND_JOBS as readonly string[]).includes(asked.job);
  if (!env.WORK || !willComeBack || !isLong) return null;
  const id = crypto.randomUUID();
  await addWork(env, { id, job: asked.job, asked: inFewWords(asked), by });
  await env.WORK.get(env.WORK.idFromName(id)).begin({ id, by, asked });
  return id;
}

const workRoutes = [
  route({
    method: 'GET',
    path: '/assistant/work',
    access: 'device',
    handle: async ({ env }) => json({ work: await listUnfinished(env) }),
  }),
  route({
    method: 'GET',
    path: '/assistant/work/:id',
    access: 'device',
    async handle({ env, param }) {
      const work = await getWork(env, param('id'));
      if (!work) throw noWork();
      if (work.state !== 'done') return json(work);
      return json({ ...work, reply: { ...work.reply, usage: await monthSoFar(env) } });
    },
  }),
  route({
    method: 'DELETE',
    path: '/assistant/work/:id',
    access: 'device',
    async handle({ env, param }) {
      if (!(await removeWork(env, param('id')))) throw noWork();
      return noContent();
    },
  }),
];

export const assistantRoutes = [
  route({
    method: 'POST',
    path: '/assistant',
    access: 'device',
    shape: shapes.assistant,
    maxBodyBytes: config.maxRequestBytes,
    async handle({ env, body, device, request }) {
      const started = await inBackground(env, request, body, device.person);
      if (started) return json({ work: { id: started } }, ACCEPTED);
      const model = configuredModel(env);
      const reply = await runJob(env, model, body, device.person);
      const usage = await monthSoFar(env);
      return json({ ...reply, usage, ...(model.isExample && { example: true }) });
    },
  }),
  ...workRoutes,
  ...draftRoutes,
  ...proposalRoutes,
];
