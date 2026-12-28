/** Turns "Robin likes carrots soft" into a preference the planner can count, to be accepted. */
import { under, type Choice } from '@cooking-assistant/core';
import * as z from 'zod';
import config from '../../config/assistant.json';
import { library } from '../../data/library.ts';
import { describePreference } from '../../proposals/describe-people.ts';
import { showProposals } from '../../proposals/show.ts';
import type { PreferenceChange } from '../../proposals/types.ts';
import { getHousehold } from '../../store/household.ts';
import { addProposals, type NewProposal } from '../../store/proposals.ts';
import { askModel } from '../ask.ts';
import type { Job } from '../job.ts';
import { pseudonyms } from '../pseudonyms.ts';

const liking = z.object({ who: z.string(), kind: z.string(), option: z.string() });
const answerShape = z.object({
  preferences: z.array(liking).max(config.maxProposals),
  answer: z.string().optional(),
});

const NOBODY = { people: [], groups: [] };

export const preference: Job<unknown> = async ({ env, model, text }) => {
  const { recipes } = await library(env);
  const household = (await getHousehold(env)).household ?? NOBODY;
  const hidden = pseudonyms(household);
  const choices = Object.values(recipes)
    .flatMap((recipe): Choice[] => recipe.choices ?? [])
    .filter(({ split, kind }) => split && kind)
    .map(({ kind, options }) => ({
      kind,
      options: options.map(({ id, label }) => ({ id, label })),
    }));

  const toProposal = ({ who, kind, option }: z.infer<typeof liking>): NewProposal | null => {
    const id = hidden.reveal(who);
    const isOffered = choices.some(
      (choice) => choice.kind === kind && choice.options.some((one) => one.id === option),
    );
    if (id === undefined || !isOffered) return null;
    const change: PreferenceChange = { kind: 'preference', preference: { who: id, kind, option } };
    const shown = describePreference(change, household, recipes);
    const origin = { reason: 'From what you said.', from: 'app' as const };
    return { ...origin, change, shown, was: null, isExample: model.isExample };
  };

  const { proposals, answer } = await askModel(env, model, {
    job: 'preference',
    text: hidden.hide(text),
    facts: { people: hidden.ids, choices },
    shape: answerShape,
    judge(given) {
      const made = given.preferences.map(toProposal);
      const errors = made.flatMap((one, index) =>
        one
          ? []
          : under(`preferences/${index}`, [
              { path: '', message: 'does not name a listed person, choice and option' },
            ]),
      );
      const kept = made.filter((one) => one !== null);
      return errors.length > 0
        ? { ok: false, errors }
        : { ok: true, value: { proposals: kept, answer: given.answer } };
    },
  });
  const stored = await addProposals(env, proposals);
  return { proposals: await showProposals(env, stored), ...(answer && { answer }) };
};
