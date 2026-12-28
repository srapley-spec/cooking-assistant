import { useCallback } from 'preact/hooks';
import { getPlan } from '../api/plans.ts';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { useProposals, type Proposals } from '../assistant/use-proposals.ts';
import { describeProposals } from '../assistant/words.ts';
import type { MealStep } from '../components/meal-steps.tsx';
import { useLoaded, type Loading } from '../loading/use-loaded.ts';
import { mealSteps } from '../meal/meal-steps.ts';
import { mealSummary } from '../meal/meal-summary.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices } from '../services.ts';

export interface MealSet {
  steps: MealStep[];
  summary: string;
  /** Where the simple changes are made, without the assistant. */
  changeHref: string;
}

export interface AdjustPage {
  meal: Loading<MealSet>;
  conversation: Conversation;
  proposals: Proposals;
  planHref: string;
}

export function useAdjustPage(id: string): AdjustPage {
  const { api } = useServices();
  const load = useCallback(async (): Promise<MealSet> => {
    const { plan } = await getPlan(api, id);
    return {
      steps: mealSteps({ current: 'adjust', menu: plan.menu, plan: id }),
      summary: mealSummary(plan),
      changeHref: withQuery(ROUTES.menu, { id: plan.menu, plan: id }),
    };
  }, [api, id]);
  const proposals = useProposals({ plan: id });

  return {
    meal: useLoaded(load),
    conversation: useAssistant({
      job: 'adjust',
      context: () => ({ plan: id }),
      inWords: describeProposals,
      onReply: proposals.loading.reload,
    }),
    proposals,
    planHref: withQuery(ROUTES.plan, { id }),
  };
}
