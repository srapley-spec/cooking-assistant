/** The public record of a cook: what was planned, what happened and what nobody recorded. */
import { measuredFrom, takenAt } from '@cooking-assistant/core';
import type {
  CookRecord,
  FoodPhoto,
  MarkRecord,
  Plan,
  PublishChoice,
} from '@cooking-assistant/core';
import { withoutReasons } from '../meals/reasons.ts';
import type { CookHistory } from '../live/record.ts';
import type { StoredFeedback } from '../store/feedback.ts';

type RecordedStep = CookRecord['steps'][number];
type RecordedProbe = NonNullable<CookRecord['probes']>[number];

export interface RecordParts {
  history: CookHistory;
  plan: Plan;
  name?: string | undefined;
  feedback: StoredFeedback[];
  photos: FoodPhoto[];
}

/** Steps of recipes. A row or timer somebody typed themselves is left out: it can name a person. */
const plannedSteps = ({ steps }: CookHistory) => steps.filter(({ recipeId }) => recipeId !== null);

interface Row {
  id: string;
  text: string;
  marked?: MarkRecord | undefined;
}

const recordRow = ({ id, text, marked }: Row): RecordedStep => ({
  ...{ id, text, status: marked?.mark ?? 'not-confirmed' },
  ...(marked?.mark === 'done' && { actual: { end: marked.at } }),
});

/** What was done beforehand, which has no planned time, and then the steps of the cook. */
const recordSteps = (history: CookHistory): RecordedStep[] => [
  ...history.prep.filter(({ recipeId }) => recipeId !== null).map(recordRow),
  ...plannedSteps(history).map(({ id, text }) => {
    const planned = history.planned[id];
    return {
      ...recordRow({ id, text, marked: history.marks[id] }),
      ...(planned && { planned }),
    };
  }),
];

/** A probe can move from one thing to the next, so each step has the readings of its own time. */
function recordProbes(history: CookHistory): RecordedProbe[] {
  const uses = plannedSteps(history).flatMap((step) =>
    (step.probes ?? []).map((probe) => ({
      ...{ step, probe },
      taken: takenAt(step, probe),
      from: measuredFrom(step, probe),
    })),
  );
  // One probe has a curve for each thing it was in.
  const curves = Map.groupBy(history.probes, ({ number }) => number);
  return uses.map(({ step, probe, taken, from }) => {
    const others = uses.filter((other) => other.probe.number === probe.number);
    const next = others
      .map((other) => other.taken)
      .filter((other) => other > taken)
      .sort()[0];
    const isFirst = !others.some((other) => other.taken < taken);
    const readings = (curves.get(probe.number) ?? [])
      .flatMap((curve) => curve.readings)
      .filter(({ at }) => (isFirst || at >= from) && (next === undefined || at < next));
    return {
      ...{ number: probe.number, step: step.id, place: probe.label, target: probe.target },
      readings,
    };
  });
}

/** Words somebody typed can name a person, so a part of the food they added is not called by them. */
const withoutTyped = (probes: RecordedProbe[], { steps }: CookHistory): RecordedProbe[] =>
  probes.map((probe) => {
    const places = steps.find(({ id }) => id === probe.step)?.places ?? [];
    const isTyped = places.some(({ label, added }) => added && label === probe.place);
    return isTyped ? { ...probe, place: `Another part, probe ${probe.number}` } : probe;
  });

/** Shown as gaps, never filled in. */
const gapsIn = (steps: RecordedStep[], probes: RecordedProbe[]): CookRecord['gaps'] => [
  ...steps
    .filter(({ status }) => status === 'not-confirmed')
    .map(({ id }) => ({ about: id, text: 'Nobody confirmed when this was done.' })),
  ...probes
    .filter(({ readings }) => readings.length === 0)
    .map(({ step, place }) => ({
      about: step,
      text: `No temperatures were recorded for: ${place}.`,
    })),
];

/** When each step was meant to end and did, and what the probes read. Only what was recorded. */
export interface Happened {
  steps: RecordedStep[];
  probes: RecordedProbe[];
}

export const whatHappened = (history: CookHistory): Happened => ({
  steps: recordSteps(history),
  probes: recordProbes(history),
});

export const gapsOf = ({ steps, probes }: Happened): CookRecord['gaps'] => gapsIn(steps, probes);

export const photoFile = (id: string): string => `${id}.jpg`;

/** Only what somebody ticked: free text can name a person, and no check here could tell. */
function sharedWords(
  { feedback, plan, history }: RecordParts,
  choice: PublishChoice,
): Pick<CookRecord, 'feedback'> {
  const wholeMeal = { level: 'menu' as const, id: plan.menu ?? history.id };
  const shared = feedback
    .filter(({ target }) => (target ? choice.feedback : choice.notes))
    .map(({ by, target, text }) => ({ by, target: target ?? wholeMeal, text }));
  return shared.length > 0 ? { feedback: shared } : {};
}

function sharedPhotos({ photos }: RecordParts, choice: PublishChoice): Pick<CookRecord, 'photos'> {
  const shared = photos
    .filter(({ id }) => choice.photos.includes(id))
    .map(({ id, target, caption }) => ({
      ...{ file: photoFile(id), target },
      ...(caption && { caption }),
    }));
  return shared.length > 0 ? { photos: shared } : {};
}

function planned({ plan, history }: RecordParts): Partial<CookRecord> {
  const { menu, choices, adaptations } = plan;
  return {
    ...(menu && { menu }),
    ...(choices && { choices }),
    ...(adaptations && {
      adaptations: withoutReasons(adaptations),
    }),
    pins: history.pins,
  };
}

export function cookRecord(parts: RecordParts, choice: PublishChoice): CookRecord {
  const { history, plan, name } = parts;
  const { steps, ...happened } = whatHappened(history);
  const probes = withoutTyped(happened.probes, history);
  return {
    ...{ v: 1, id: history.id },
    ...(name && { name }),
    ...planned(parts),
    ...{ date: plan.date, away: history.mode === 'away', headCount: plan.headCount },
    courses: plan.courses.map((course) => ({
      id: course.id,
      name: course.name,
      plannedServeAt: course.serveAt,
    })),
    steps,
    ...(probes.length > 0 && { probes }),
    gaps: gapsIn(steps, probes),
    ...sharedWords(parts, choice),
    ...sharedPhotos(parts, choice),
  };
}
