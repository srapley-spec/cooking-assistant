/** Putting a meal on a day, moving it and taking it off. */
import type { Library, Plan, SavedPlan } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { toSizedPlan, type Size } from '../amounts/how-much-view.ts';
import { createPlan, removePlan, savePlan } from '../api/plans.ts';
import { formatClock } from '../format/time.ts';
import { count } from '../format/words.ts';
import { useSaving } from '../loading/use-saving.ts';
import { movePlanTo } from '../meal/move-plan.ts';
import { nameOf } from '../meal/name-of.ts';
import { newDraft } from '../menu/meal-draft.ts';
import type { MealSource } from '../menu/meal-source.ts';
import { useServices } from '../services.ts';
import { dayInWords } from './day-words.ts';

export interface MealChanges {
  saving: boolean;
  problem: string | null;
  /** The last thing done, in a sentence. */
  done: string | null;
  /** The meal that was added, if that is what was done. */
  added: string | null;
  /** Null when it cannot be taken back. */
  undo: (() => void) | null;
  /** Each answers whether it was done. */
  /** `size` is how much to make, when somebody has said. */
  add: (source: MealSource, date: string, library: Library, size?: Size) => Promise<boolean>;
  move: (saved: SavedPlan, date: string, library: Library) => Promise<boolean>;
  remove: (plan: Plan, library: Library) => Promise<boolean>;
}

interface Done {
  text: string;
  added?: string;
  undo: (() => Promise<unknown>) | null;
}

function forWhomAndWhen({ courses: [first], headCount }: Plan): string {
  const who = `for ${count(headCount, 'person', 'people')}`;
  return first ? `${who} at ${formatClock(first.serveAt)}` : who;
}

export function useMealChanges(today: string, reload: () => void): MealChanges {
  const { api, drafts } = useServices();
  const [done, setDone] = useState<Done | null>(null);
  const { saving, problem, run } = useSaving(() => {
    // Somebody else changed the meal since, so there is nothing left to take back.
    setDone(null);
    reload();
  });

  const change = (work: () => Promise<Done | null>): Promise<boolean> =>
    run(async () => {
      setDone(await work());
      reload();
    });

  const moveTo = ({ revision, plan }: SavedPlan, date: string) =>
    savePlan(api, { revision, plan: movePlanTo(plan, date) });

  return {
    saving,
    problem,
    done: done?.text ?? null,
    added: done?.added ?? null,
    undo: done?.undo
      ? () => {
          const { undo } = done;
          void change(async () => {
            await undo?.();
            return null;
          });
        }
      : null,
    add: (source, date, library, size) =>
      change(async () => {
        const draft = { ...newDraft(source, Date.now()), date };
        const { plan } = await createPlan(
          api,
          toSizedPlan(source, draft, library.recipes, { size }),
        );
        return {
          text: `${source.name} added to ${dayInWords(date, today)}, ${forWhomAndWhen(plan)}. Change that under Choose.`,
          added: plan.id,
          undo: () => removePlan(api, plan.id),
        };
      }),
    move: (saved, date, library) =>
      change(async () => {
        const moved = await moveTo(saved, date);
        return {
          text: `${nameOf(saved.plan, library)} moved to ${dayInWords(date, today)}.`,
          undo: () => moveTo(moved, saved.plan.date),
        };
      }),
    remove: (plan, library) =>
      change(async () => {
        await removePlan(api, plan.id);
        drafts.forget({ menu: plan.menu ?? '', plan: plan.id });
        return {
          text: `${nameOf(plan, library)} taken off ${dayInWords(plan.date, today)}.`,
          undo: null,
        };
      }),
  };
}
