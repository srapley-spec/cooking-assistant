import type { Plan } from '@cooking-assistant/core';
import { startPrep } from '../api/plans.ts';
import { asSaid } from '../loading/problem-text.ts';
import type { Saving } from '../loading/use-saving.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices } from '../services.ts';

const ALREADY_COOKING = { conflict: 'Something is already being cooked. Open Cook to see it.' };
const WHY_NOT = { conflict: asSaid };

/** Starts cooking a plan and goes to the cook. What goes wrong is said by the screen's own save. */
export function useStartCook(run: Saving['run']): (plan: Plan) => void {
  const { address, api } = useServices();
  return ({ id, kitchen }) =>
    void run(async () => {
      await api.startCook(id, kitchen);
      address.go(withQuery(ROUTES.cook, { id }));
    }, ALREADY_COOKING);
}

/** Starts the timers of one block of what is done beforehand, and goes to the cook. */
export function useStartPrep(run: Saving['run']): (plan: Plan, block: string) => void {
  const { address, api } = useServices();
  return (plan, block) =>
    void run(async () => {
      await startPrep(api, plan, block);
      address.go(withQuery(ROUTES.cook, { id: plan.id }));
    }, WHY_NOT);
}
