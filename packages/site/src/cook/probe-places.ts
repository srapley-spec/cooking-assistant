/** What each probe is in, what it could be in, and what choosing that would do. */
import {
  isStillMeasured,
  isWaitingForProbe,
  placesOf,
  type CookState,
  type CookStep,
  type FoodKind,
  type Marks,
  type ProbePut,
} from '@cooking-assistant/core';
import type { Option } from '../components/choices.tsx';
import { formatTemperature } from '../format/measures.ts';
import { formatClock } from '../format/time.ts';
import { count } from '../format/words.ts';
import { formatReading } from './probe-view.ts';

/** The choices that are not a place. */
export const NOWHERE = 'nowhere';
export const NO_KIND = 'none';

/** Somewhere a probe can go. */
interface Place {
  stepId: string;
  /** What its step says to do. */
  text: string;
  /** Null for a part of the food that nothing is measuring or was meant to. */
  label: string | null;
  /** The probe there now. */
  number: number | null;
  /** What to suggest for a new part. */
  target: number | null;
  food: string;
  /** When its step begins, if it has not yet. */
  begins: string | null;
}

export interface ProbeRow {
  number: number;
  detail: string;
  reading: string;
  /** The id of the option it is on now. */
  chosen: string;
}

export interface ProbePlacesView {
  rows: ProbeRow[];
  options: Option[];
  places: Readonly<Record<string, Place>>;
  kinds: Option[];
  /** By kind of food: what makes it safe. */
  rules: Readonly<Record<string, FoodKind>>;
  /** Parts of food that should be measured and are not. */
  unmeasured: string[];
}

const marksOf = (steps: CookStep[]): Marks =>
  Object.fromEntries(steps.flatMap(({ id, marked }) => (marked ? [[id, marked]] : [])));

const optionId = (stepId: string, label: string | null) => JSON.stringify([stepId, label]);

const probeAt = (step: CookStep, label: string): number | null =>
  step.probes?.find((probe) => probe.label === label)?.number ?? null;

const beginsAt = ({ status, start }: CookStep) => (status === 'not-started' ? start : null);

const knownPlaces = (step: CookStep): Place[] =>
  placesOf(step).map(({ label, target }) => ({
    ...{ stepId: step.id, text: step.text, label, target },
    ...{ number: probeAt(step, label), food: NO_KIND, begins: beginsAt(step) },
  }));

const newPlace = (step: CookStep, kinds: FoodKind[]): Place => ({
  ...{ stepId: step.id, text: step.text, label: null, number: null, begins: beginsAt(step) },
  target: placesOf(step)[0]?.target ?? null,
  food: kinds.find(({ id }) => step.foods?.includes(id))?.id ?? NO_KIND,
});

function wordsFor({ label }: Place, step: CookStep): string {
  if (label !== null) return `${label} · ${step.text}`;
  const isMeasured = placesOf(step).length > 0;
  return `${isMeasured ? 'Another part' : 'Something'} in: ${step.text}`;
}

/** Where a probe is now and where it goes next, in time order. */
function detailFor(number: number, steps: CookStep[]): string {
  const uses = steps.flatMap((step) =>
    (step.probes ?? [])
      .filter((probe) => probe.number === number)
      .map(({ label }) =>
        step.status === 'not-started' ? `${label}, from ${formatClock(step.start)}` : label,
      ),
  );
  return uses.length > 0 ? uses.join('. Then ') : 'Not in use';
}

function readingsOf({ probes, spareProbes = [] }: CookState): Map<number, number | null> {
  const used = probes.map(
    ({ number, value, stale, settling }) =>
      [number, stale ? null : (value ?? settling?.value ?? null)] as const,
  );
  const spare = spareProbes.map(({ number, value }) => [number, value] as const);
  return new Map([...used, ...spare].sort(([a], [b]) => a - b));
}

export function toProbePlaces(cook: CookState): ProbePlacesView | null {
  // An older Worker says nothing of the other probes, and cannot be told where one is.
  if (!cook.spareProbes) return null;
  const { steps, foodKinds = [] } = cook;
  const marks = marksOf(steps);
  const open = steps.filter(({ id }) => !marks[id]);
  const measured = open.filter((step) => isStillMeasured(step, marks));
  // Food that is waiting for a probe first, then timers, each in time order.
  const cooking = [
    ...open.filter(({ kind }) => kind === 'probe'),
    ...open.filter(({ kind }) => kind === 'fixed'),
  ];
  const listed = cooking.flatMap((step) =>
    [...knownPlaces(step), newPlace(step, foodKinds)].map((place) => ({ place, step })),
  );
  const idOf = ({ stepId, label }: Place) => optionId(stepId, label);
  const now = (number: number) =>
    listed.find(({ place, step }) => place.number === number && measured.includes(step))?.place;
  return {
    rows: [...readingsOf(cook)].map(([number, value]) => {
      const place = now(number);
      return {
        number,
        detail: detailFor(number, measured),
        reading: value === null ? '–' : formatReading(value),
        chosen: place ? idOf(place) : NOWHERE,
      };
    }),
    options: [
      { id: NOWHERE, label: 'Not in use' },
      ...listed.map(({ place, step }) => ({ id: idOf(place), label: wordsFor(place, step) })),
    ],
    places: Object.fromEntries(listed.map(({ place }) => [idOf(place), place])),
    kinds: [
      ...foodKinds.map(({ id, label }) => ({ id, label })),
      { id: NO_KIND, label: 'Something else' },
    ],
    rules: Object.fromEntries(foodKinds.map((kind) => [kind.id, kind])),
    unmeasured: measured
      .filter(isWaitingForProbe)
      .flatMap(knownPlaces)
      .flatMap(({ label, number }) => (label !== null && number === null ? [label] : [])),
  };
}

/** What makes a kind of food safe, or null where there is no rule. */
export function safetyText(rule: FoodKind | undefined): string | null {
  if (rule?.sear) return 'Only safe if the whole outside has been seared.';
  if (rule?.minimum === undefined) return null;
  const stay = rule.hold ? ` for ${count(rule.hold.minutes, 'minute')}` : '';
  return `Safe from ${formatTemperature(rule.minimum)}${stay}.`;
}

/** Where the plan has this probe going already, so there is nothing to change until then. */
export function laterText(view: ProbePlacesView, { number, chosen }: ProbeRow, picked: string) {
  const place = view.places[picked];
  if (picked === chosen || place?.number !== number || place.begins === null) return null;
  const when = `Probe ${number} goes on to this at about ${formatClock(place.begins)}.`;
  const first = view.places[chosen];
  // What begins later can wait for the first, so only finishing with that is sure to pass it on.
  return first?.begins === null
    ? `${when} If it is in already, mark “${first.text}” as done.`
    : when;
}

/** What happens to another probe that is there already. */
export function swapText(view: ProbePlacesView, { number, chosen }: ProbeRow, picked: string) {
  const other = view.places[picked]?.number ?? null;
  if (other === null || other === number) return null;
  return chosen === NOWHERE
    ? `Probe ${other} is there now. It will no longer be in use.`
    : `Probe ${other} is there now. The two will change places.`;
}

export interface Typed {
  label: string;
  target: number | null;
  kind: string;
}

/** A new part of the food, or undefined while something is missing or would not be safe. */
function newPut(
  { places, rules }: ProbePlacesView,
  stepId: string,
  { label, target, kind }: Typed,
): ProbePut | undefined {
  const lowest = rules[kind]?.minimum ?? 0;
  const isTaken = Object.values(places).some((one) => one.stepId === stepId && one.label === label);
  if (label === '' || isTaken || target === null || target < lowest) return undefined;
  return { stepId, label, target, food: kind === NO_KIND ? null : kind };
}

/** What to send, null to take the probe out, or undefined while something is missing. */
export function probePut(
  view: ProbePlacesView,
  picked: string,
  typed: Typed,
): ProbePut | null | undefined {
  if (picked === NOWHERE) return null;
  const place = view.places[picked];
  if (!place) return undefined;
  const { stepId, label } = place;
  return label === null
    ? newPut(view, stepId, { ...typed, label: typed.label.trim() })
    : { stepId, label };
}
