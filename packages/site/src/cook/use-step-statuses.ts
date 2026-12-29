import type { MealCook, StepStatus } from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import { useLoaded } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';

/** By step id. */
export type StepStatuses = Readonly<Record<string, StepStatus>>;

const NONE: StepStatuses = {};

/** How far a cook has got, for a screen that shows its steps but does not follow it live. */
export function useStepStatuses(cook: MealCook | null): StepStatuses {
  const { api } = useServices();
  const id = cook?.id;
  const load = useCallback(async (): Promise<StepStatuses> => {
    if (id === undefined) return NONE;
    const { steps } = await api.cookState(id);
    return Object.fromEntries(steps.map((step) => [step.id, step.status]));
  }, [api, id]);
  const { state } = useLoaded(load);
  return state.kind === 'ready' ? state.value : NONE;
}
