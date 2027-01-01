/**
 * A pretend house: what the ovens and probes would send in one minute of a cook. As the real one
 * does, it sends nothing while no oven is on and no probe is in food.
 */
import type { CookState, CookStep } from '@cooking-assistant/core';
import { house } from '../app.ts';
import type { Meal } from './meals.ts';

const FRIDGE = 8;
const MINUTE = 60_000;
/** A probe left in food that has been taken out reads a little over its target. */
const OVERSHOOT = 2;

const isCooking = ({ status }: CookStep) =>
  status === 'under-way' || status === 'overdue-unconfirmed';

export function pretendHouse(meal: Meal) {
  /** How long each probe step was planned to take, as first seen under way. */
  const planned = new Map<string, number>();
  const crossed: Record<string, number> = {};

  function probeValue(step: CookStep, target: number, now: number, minute: number): number {
    const begun = Date.parse(step.start);
    if (!planned.has(step.id)) planned.set(step.id, (Date.parse(step.end) - begun) / MINUTE);
    const takes = (planned.get(step.id) ?? 1) * (meal.ovenSpeed ?? 1);
    const value = FRIDGE + ((target - FRIDGE) * (now - begun)) / (takes * MINUTE);
    if (value >= target) crossed[step.id] ??= minute;
    return Math.min(value, target + OVERSHOOT);
  }

  function readings(state: CookState, minute: number) {
    const now = Date.parse(state.now);
    const at = state.now;
    return state.steps.filter(isCooking).flatMap((step) => [
      ...(step.setting && step.equipment
        ? [
            {
              ...{ source: step.equipment, kind: 'oven', at, state: 'on' },
              ...{ setting: step.setting.mode, temperature: step.setting.temperature },
            },
          ]
        : []),
      ...(step.probes ?? []).map(({ number, target }) => ({
        ...{ source: `probe-${number}`, kind: 'core-temperature', at },
        value: Math.round(probeValue(step, target, now, minute) * 10) / 10,
      })),
    ]);
  }

  return {
    crossed,
    /** Sends what the house has to say about this minute, if anything. */
    async report(state: CookState, minute: number): Promise<void> {
      const sent = readings(state, minute);
      if (sent.length > 0) await house('POST', '/ingest/readings', { v: 1, readings: sent });
    },
  };
}
