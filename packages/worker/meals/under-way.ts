/** The cook that is under way for a plan, and which of the plan's prep has timers in it. */
import {
  prepBlocks,
  type CookState,
  type PlanTimeline,
  type PrepStep,
} from '@cooking-assistant/core';
import type { Env } from '../env.ts';
import { activeCook, cookObject } from '../store/cooks.ts';

/** Null too in the moment between a cook being listed and being started. */
export async function cookUnderWay(env: Env, planId: string): Promise<CookState | null> {
  const active = await activeCook(env);
  if (active?.plan !== planId) return null;
  const state = await cookObject(env, active.id).state();
  return state.ok ? state.value : null;
}

/** By block id: the cook it is in, and when its first step started. */
export function startedBlocks(prep: PrepStep[], cook: CookState | null): PlanTimeline['started'] {
  const starts = new Map(cook?.steps.map(({ id, start }) => [id, start]));
  return Object.fromEntries(
    prepBlocks(prep).flatMap((block) => {
      const [at] = block.steps.flatMap(({ id }) => starts.get(id) ?? []).sort();
      return cook && at !== undefined ? [[block.id, { cook: cook.id, at }]] : [];
    }),
  );
}
