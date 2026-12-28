import type { LiveStep, StepProbe, TimelineStep } from '@cooking-assistant/core';
import { later } from './time.ts';

/** A probe with no target only records, and one with no number was never handed out. */
const liveProbes = ({ probes }: TimelineStep): StepProbe[] =>
  probes.flatMap(({ number, place, target }) =>
    number === null || target === undefined ? [] : [{ number, label: place, target }],
  );

/** "Batch 1 of 4: Bake a tray". Without it, four alerts would all say the same. */
const inBatch = ({ batch }: TimelineStep, text: string) =>
  batch ? `${batch.label}: ${text}` : text;

const forWhom = ({ options }: TimelineStep): string[] =>
  options.map(({ label, headCount }) => `${label}: for ${headCount}.`);

/** A planned step as the running cook keeps it. Its id is the same, and its times are in UTC. */
export function liveStep(step: TimelineStep): LiveStep {
  const { id, recipeId, kind, after, allProbes, changed } = step;
  const { endText, equipment, setting, minutes, maxMinutes, dueBy } = step;
  const probes = liveProbes(step);
  const method = [...forWhom(step), ...step.detail];
  return {
    ...{ id, recipeId, kind, after, allProbes, changed },
    text: inBatch(step, step.text),
    minutes,
    ...(maxMinutes !== undefined && { maxMinutes }),
    ...(dueBy !== undefined && { dueBy: later(dueBy, 0) }),
    start: later(step.start, 0),
    end: later(step.end, 0),
    ...(endText !== undefined && { endText: inBatch(step, endText) }),
    ...(equipment !== undefined && { equipment }),
    ...(setting && { setting }),
    ...(probes.length > 0 && { probes }),
    ...(method.length > 0 && { method }),
  };
}
