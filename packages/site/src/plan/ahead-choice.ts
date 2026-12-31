/** Whether to do what can be done ahead the day before, that morning, or with the cooking. */
import { omit, type Plan, type PrepTime, type Timeline } from '@cooking-assistant/core';
import type { Option } from '../components/choices.tsx';

export type WhenToPrep = PrepTime | 'with-the-cooking';

export interface AheadChoice {
  options: Option<WhenToPrep>[];
  selected: WhenToPrep;
}

const WITH_THE_COOKING: WhenToPrep = 'with-the-cooking';

const LABELS: Record<WhenToPrep, string> = {
  'day-before': 'The day before',
  morning: 'In the morning',
  'with-the-cooking': 'With the cooking',
};

export function aheadChoice(
  { date, ahead }: Pick<Plan, 'date' | 'ahead'>,
  { canGetAhead = [] }: Pick<Timeline, 'canGetAhead'>,
  today: string,
): AheadChoice | null {
  if (canGetAhead.length === 0 || date < today) return null;
  const chosen = ahead ?? WITH_THE_COOKING;
  // What was chosen stays in sight once its day has come, so that it can be changed.
  const inTime = canGetAhead.filter(
    (when) => when === chosen || when !== 'day-before' || date > today,
  );
  const ids: WhenToPrep[] = [...inTime, WITH_THE_COOKING];
  return { options: ids.map((id) => ({ id, label: LABELS[id] })), selected: chosen };
}

export const planAhead = (plan: Plan, when: WhenToPrep): Plan =>
  when === 'with-the-cooking' ? omit(plan, ['ahead']) : { ...plan, ahead: when };
