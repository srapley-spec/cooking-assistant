import type { Plan } from '@cooking-assistant/core';
import type { Saving } from '../loading/use-saving.ts';
import { ROUTES } from '../routes.ts';
import { useServices } from '../services.ts';

const ALREADY_COOKING = { conflict: 'Something is already being cooked. Open Cook to see it.' };

/** Starts cooking a plan and goes to the cook. What goes wrong is said by the screen's own save. */
export function useStartCook(run: Saving['run']): (plan: Plan) => void {
  const { address, api } = useServices();
  return ({ id, kitchen }) =>
    void run(async () => {
      await api.startCook(id, kitchen);
      address.go(ROUTES.cook);
    }, ALREADY_COOKING);
}
