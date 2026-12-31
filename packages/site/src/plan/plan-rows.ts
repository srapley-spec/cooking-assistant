/** One step of the plan, in words. */
import type { PlannedStep, PlanTimeline, RecipeMap, StepStatus } from '@cooking-assistant/core';
import type { StepDetailsView } from '../components/step-details.tsx';
import type { StepRowView } from '../components/step-row.tsx';
import { STEP_FLAGS } from '../cook/step-flags.ts';
import { certaintyFlag } from '../format/certainty.ts';
import { formatHeat, formatMinutes, formatSetting, formatTemperature } from '../format/measures.ts';
import { readable } from '../format/words.ts';
import { newNeeds, stepNeeds } from '../meal/step-needs.ts';

export interface PlanRow {
  row: StepRowView;
  details: StepDetailsView;
  /** Null for a timed step, which is marked in the cook. */
  marked: { finished: boolean } | null;
}

export interface RowContext extends Pick<PlanTimeline, 'equipmentLabels'> {
  recipes: RecipeMap;
}

/** Rows for something that belongs to no dish, such as laying the table. */
export const NO_DISH = 'Also';

/** "Example veg · Example carrots" for a part, or only the dish. */
export function dishName({ dishId, recipeId }: PlannedStep, recipes: RecipeMap): string | null {
  const names = [dishId, recipeId].flatMap((id) => (id === null ? [] : (recipes[id]?.name ?? id)));
  return names.length === 0 ? null : [...new Set(names)].join(' · ');
}

function factsOf(step: PlannedStep): string[] {
  const { min, max, planned } = step.minutes;
  const lasts = min === max ? planned : { min, max };
  return [
    planned > 0 && formatMinutes(lasts),
    step.setting && formatSetting(step.setting),
    ...step.probes.flatMap(({ place, target }) =>
      target === undefined ? [] : [`${formatTemperature(target)} in the ${place}`],
    ),
  ].filter((fact): fact is string => Boolean(fact));
}

function tagsOf(step: PlannedStep, { equipmentLabels }: RowContext): string[] {
  const { equipment, options, batch, setting } = step;
  return [
    equipment && (equipmentLabels[equipment] ?? readable(equipment)),
    setting && formatHeat(setting),
    batch && `${batch.label} ${batch.number} of ${batch.of}`,
    ...options.map(({ label, headCount }) => `${label}, for ${headCount}`),
  ].filter((tag): tag is string => Boolean(tag));
}

export function toRow(
  step: PlannedStep,
  clock: string,
  context: RowContext,
  status: StepStatus = 'not-started',
): PlanRow {
  const certainty = certaintyFlag(step.certainty);
  return {
    row: {
      id: step.id,
      clock,
      text: step.text,
      needs: newNeeds(step),
      tags: tagsOf(step, context),
      flag: STEP_FLAGS[status],
      quiet: status === 'done' || status === 'skipped',
      changed: step.changed,
      ...(certainty && { certainty }),
    },
    details: {
      dish: dishName(step, context.recipes),
      facts: factsOf(step),
      needs: stepNeeds(step),
      method: step.detail,
      ...(step.endText !== undefined && { then: step.endText }),
    },
    marked: null,
  };
}
