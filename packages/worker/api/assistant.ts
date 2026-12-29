import { configuredModel } from '../assistant/model.ts';
import { runJob } from '../assistant/run.ts';
import config from '../config/assistant.json';
import { inDraft } from '../assistant/new-recipes.ts';
import { recipeChange } from '../data/documents.ts';
import { save } from '../data/save.ts';
import { isMadeUp, stillUntested } from '../data/untested.ts';
import { acceptProposal, acceptTogether } from '../proposals/accept.ts';
import { showProposals } from '../proposals/show.ts';
import { getDraft, listDrafts, removeDraft } from '../store/drafts.ts';
import { monthSoFar } from '../store/model-usage.ts';
import { getProposal, listProposals, settleProposals, waitingFor } from '../store/proposals.ts';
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
    async handle({ env, param, body, device }) {
      const draft = await getDraft(env, param('id'));
      if (!draft) throw noDraft();
      if (draft.example) throw onlyAnExample();
      const checked = isMadeUp(draft) ? stillUntested(body) : body;
      const commit = await save(env, device.person, (library) =>
        recipeChange(library, inDraft(checked), 'new'),
      );
      await removeDraft(env, param('id'));
      return json({ id: body.recipe.id, commit }, 201);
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
    async handle({ env, body, device }) {
      const waiting = await listProposals(env, {});
      const agreed = waiting.filter(({ id }) => body.ids.includes(id));
      if (agreed.length < new Set(body.ids).size) {
        throw new ApiError('conflict', 'One of these has already been answered.');
      }
      if (agreed.some(({ isExample }) => isExample)) throw onlyAnExample();
      await acceptTogether(env, agreed, device.person);
      return noContent();
    },
  }),
  route({
    method: 'POST',
    path: '/proposals/:id/accept',
    access: 'device',
    async handle({ env, param, device }) {
      const proposal = await getProposal(env, param('id'));
      if (!proposal) throw noProposal();
      if (proposal.isExample) throw onlyAnExample();
      await acceptProposal(env, proposal, device.person);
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

export const assistantRoutes = [
  route({
    method: 'POST',
    path: '/assistant',
    access: 'device',
    shape: shapes.assistant,
    maxBodyBytes: config.maxRequestBytes,
    async handle({ env, body, device }) {
      const model = configuredModel(env);
      const reply = await runJob(env, model, body, device.person);
      const usage = await monthSoFar(env);
      return json({ ...reply, usage, ...(model.isExample && { example: true }) });
    },
  }),
  ...draftRoutes,
  ...proposalRoutes,
];
