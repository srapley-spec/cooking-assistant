import type { AssistantJobs, CookStep, TimelineStep } from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import type { ApiClient } from '../api/client.ts';
import { getTimeline } from '../api/plans.ts';
import { useHandOff, type HandOff } from '../assistant/use-hand-off.ts';
import type { StepDetailsView } from '../components/step-details.tsx';
import { formatSetting } from '../format/measures.ts';
import { formatClock } from '../format/time.ts';
import { readable } from '../format/words.ts';
import { useLoaded, type Loading } from '../loading/use-loaded.ts';
import { useMeal, type Meal } from '../meal/use-meal.ts';
import { useServices } from '../services.ts';

type About = AssistantJobs['ask-step'];

export interface AskedStep {
  text: string;
  details: StepDetailsView;
}

export interface AskPage {
  meal: Meal;
  about: About;
  step: Loading<AskedStep | null>;
  handOff: HandOff;
}

const BY_VOICE =
  'I’m cooking now. You can see the timers, the probes and the plan. What should I do next?';

function toAsked(step: CookStep | TimelineStep, method: string[]): AskedStep {
  const { text, start, equipment, setting } = step;
  return {
    text,
    details: {
      dish: null,
      needs: [],
      method,
      facts: [
        `At ${formatClock(start)}`,
        equipment && readable(equipment),
        setting && formatSetting(setting),
      ].filter((fact): fact is string => Boolean(fact)),
    },
  };
}

/** The step as the meal has it now: from the cook while there is one, otherwise from the plan. */
async function findStep(api: ApiClient, about: About): Promise<AskedStep | null> {
  if ('cook' in about) {
    const { steps } = await api.cookState(about.cook);
    const step = steps.find(({ id }) => id === about.step);
    return step ? toAsked(step, step.method ?? []) : null;
  }
  const { timeline } = await getTimeline(api, about.plan);
  const step = timeline.steps.find(({ id }) => id === about.step);
  return step ? toAsked(step, step.detail) : null;
}

export function useAskPage(about: About): AskPage {
  const { api } = useServices();
  // Held as text, because a new object each time would fetch it again.
  const key = JSON.stringify(about);
  const load = useCallback(() => findStep(api, JSON.parse(key) as About), [api, key]);
  const isCook = 'cook' in about;
  const meal = useMeal(
    isCook ? 'cook' : 'plan',
    isCook ? { cookId: about.cook } : { plan: about.plan },
  );
  return { about, meal, step: useLoaded(load), handOff: useHandOff(BY_VOICE) };
}
