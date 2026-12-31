import type { LiveStep, ProbePlace, StepProbe, TimelineStep } from '@cooking-assistant/core';
import { later } from './time.ts';

/** A probe with no target only records, and one with no number was never handed out. */
const liveProbes = ({ probes }: TimelineStep): StepProbe[] =>
  probes.flatMap(({ number, place, target, hold }) =>
    number === null || target === undefined
      ? []
      : [{ number, label: place, target, ...(hold && { hold }) }],
  );

/** Everywhere with a target, also where no probe was free. */
const livePlaces = ({ probes }: TimelineStep): ProbePlace[] =>
  probes.flatMap(({ place, target, hold }) =>
    target === undefined ? [] : [{ label: place, target, ...(hold && { hold }) }],
  );

function measuring(step: TimelineStep): Pick<LiveStep, 'probes' | 'places'> {
  const [probes, places] = [liveProbes(step), livePlaces(step)];
  return { ...(probes.length > 0 && { probes }), ...(places.length > 0 && { places }) };
}

/** The foods it sears, and those it measures, also with a probe that was never handed out. */
function foodsIn({ sears = [], probes }: TimelineStep): Pick<LiveStep, 'sears' | 'foods'> {
  const foods = [...new Set(probes.flatMap(({ food }) => food ?? []))];
  return { ...(sears.length > 0 && { sears }), ...(foods.length > 0 && { foods }) };
}

/** "Batch 1 of 4: Bake a tray". Without it, four alerts would all say the same. */
const inBatch = ({ batch }: TimelineStep, text: string) =>
  batch ? `${batch.label}: ${text}` : text;

const forWhom = ({ options }: TimelineStep): string[] =>
  options.map(({ label, headCount }) => `${label}: for ${headCount}.`);

/** A planned step as the running cook keeps it. Its id is the same, and its times are in UTC. */
export function liveStep(step: TimelineStep): LiveStep {
  const { id, recipeId, topic, kind, after, allProbes, changed } = step;
  const { endText, equipment, setting, ingredients, minutes, maxMinutes, dueBy } = step;
  const method = [...forWhom(step), ...step.detail];
  return {
    ...{ id, recipeId, kind, after, allProbes, changed },
    ...(topic !== undefined && { topic }),
    text: inBatch(step, step.text),
    minutes,
    ...(maxMinutes !== undefined && { maxMinutes }),
    ...(dueBy !== undefined && { dueBy: later(dueBy, 0) }),
    start: later(step.start, 0),
    end: later(step.end, 0),
    ...(endText !== undefined && { endText: inBatch(step, endText) }),
    ...(equipment !== undefined && { equipment }),
    ...(setting && { setting }),
    ...measuring(step),
    ...foodsIn(step),
    ...(method.length > 0 && { method }),
    ...(ingredients && { ingredients }),
  };
}
