/** Opens a stage of a meal that has not been reached yet. It only shows; it never starts anything. */
import { useQuery } from '../query.ts';
import { StageAhead } from '../screens/meal/stage-ahead.tsx';
import type { MealStage } from './meal-steps.ts';
import { useMeal } from './use-meal.ts';

export type StageToCome = Exclude<MealStage, 'choose'>;

export const stageAhead = (stage: StageToCome) =>
  function StageAheadScreen() {
    const [menu, plan] = [useQuery('menu'), useQuery('plan')];
    return <StageAhead stage={stage} meal={useMeal(stage, { menu, plan })} />;
  };
