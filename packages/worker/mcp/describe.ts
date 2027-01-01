/** What the tools say in a few plain sentences, for an assistant to read aloud from. Pure. */
import {
  attentionAt,
  currentAndNext,
  type forReadingOut,
  isWaitingForProbe,
  type AllergenAnswer,
  type CookState,
  type CookStep,
  type Cupboard,
  type Draft,
  type DraftChanged,
  type FrozenThing,
  type Kitchen,
  type OvenState,
  type ProbeCurve,
  type ProbeState,
  type Problem,
  type Proposal,
  type Recipe,
} from '@cooking-assistant/core';
import { MINUTE, spell } from '../live/time.ts';
import type { Eater } from './people.ts';

/**
 * What comes next. At the cook's own pace that has no time: it is whenever the cook gets to it,
 * which for what waits on a running timer is after that.
 */
function nextToDo({ steps, now, rules }: CookState): string[] {
  const { current, next } = currentAndNext(steps, rules.pace);
  if (rules.pace !== 'own') return next ? [`Next: ${next.text}, ${fromNow(next.start, now)}.`] : [];
  const waiting = steps.find(({ status }) => status === 'not-started');
  const step = current?.status === 'not-started' ? current : (next ?? waiting);
  return step ? [`Next, when the cook is ready: ${step.text}.`] : [];
}

export function fromNow(time: string, now: string): string {
  const minutes = Math.round((Date.parse(time) - Date.parse(now)) / MINUTE);
  if (minutes === 0) return 'now';
  const size = spell(Math.abs(minutes));
  return minutes > 0 ? `in ${size}` : `${size} ago`;
}

function ending(step: CookStep, now: string): string {
  if (isWaitingForProbe(step)) return 'until its probe reaches target';
  return `ends ${fromNow(step.end, now)}`;
}

function describeForecast({ forecast, stale, hold }: ProbeState, now: string): string {
  if (stale && !forecast) return ' This reading is old: check by hand.';
  if (!forecast) return '';
  const sure = forecast.confidence === 'high' ? '' : ' That is a rough forecast.';
  const when = fromNow(forecast.eta, now);
  if (!hold) return ` Expected at target ${when}.${sure}`;
  const stay = `it has to stay at ${hold.minimum}°C or above for ${spell(hold.minutes)}`;
  return ` Expected to be ready ${when}: ${stay}.${sure}`;
}

export function describeProbe(probe: ProbeState, now: string): string {
  const { number, label, value, target, holdSafety } = probe;
  if (value === null) return `Probe ${number}, ${label}: no reading yet, target ${target}°C.`;
  const outlook = describeForecast(probe, now);
  const note = holdSafety?.note ? ` ${holdSafety.note}.` : '';
  const danger = holdSafety?.state === 'dropped' ? ` Warning: ${holdSafety.message}.${note}` : '';
  return `Probe ${number}, ${label}: ${value}°C, target ${target}°C.${outlook}${danger}`;
}

function describeOven({ id, reported }: OvenState): string[] {
  if (reported?.measured === undefined) return [];
  const state = reported.on ? 'on' : 'off';
  return [`The ${id.replaceAll('-', ' ')} is ${state} and ${reported.measured}°C inside.`];
}

function describeLateness(state: CookState): string[] {
  const { behindMinutes, soonerMinutes: early = 0, problems } = state;
  const late = `The meal is running ${spell(behindMinutes)} late.`;
  const sooner = `The meal could be eaten ${spell(early)} sooner, if they want to move it.`;
  return [
    ...(behindMinutes > 0 ? [late] : []),
    ...(early > 0 ? [sooner] : []),
    ...problems.map(({ message }) => `${message}.`),
  ];
}

export function describeCook(state: CookState): string {
  const { steps, now } = state;
  const find = (id: string) => steps.find((step) => step.id === id);
  const unconfirmed = state.unconfirmed
    .map(find)
    .filter((step) => step !== undefined)
    .map((step) => `Not confirmed: ${step.text}, due ${fromNow(attentionAt(step), now)}.`);
  return [
    ...(state.finished ? ['This cook has ended.'] : []),
    ...unconfirmed,
    ...describeLateness(state),
    ...(state.degraded ? ['The house has stopped sending temperatures. Check by hand.'] : []),
    ...steps.filter(({ status }) => status === 'due').map(({ text }) => `To do now: ${text}.`),
    ...steps
      .filter(({ status }) => status === 'under-way')
      .map((step) => `Under way: ${step.text}, ${ending(step, now)}.`),
    ...nextToDo(state),
    ...state.probes.map((probe) => describeProbe(probe, now)),
    ...state.ovens.flatMap(describeOven),
    ...state.ovens
      .filter(({ matches }) => matches === false)
      .map(({ id }) => `The ${id} is not set to what the step needs.`),
    ...state.courses.map(({ name, serveAt }) => `${name} is served ${fromNow(serveAt, now)}.`),
  ].join('\n');
}

export function describeCurve({ label, readings }: ProbeCurve): string[] {
  const [first] = readings;
  const last = readings.at(-1);
  if (!first || !last) return [];
  const minutes = Math.round((Date.parse(last.at) - Date.parse(first.at)) / MINUTE);
  return [`${label} went from ${first.value}°C to ${last.value}°C in ${spell(minutes)}.`];
}

export function describeMark({ text, marked }: CookStep): string {
  return marked ? `Marked ${marked.mark}: ${text}.` : `Not marked: ${text}.`;
}

function describeChange({
  title,
  before,
  after,
}: Pick<Proposal, 'title' | 'before' | 'after'>): string {
  const change = [before && `now ${before}`, after ? `would be ${after}` : 'would be removed'];
  return `${title}: ${change.filter(Boolean).join(', ')}.`;
}

export const describeProposal = (proposal: Proposal): string =>
  `Waiting for a yes in the app. ${describeChange(proposal)}`;

/** What a set would change, what to check before saying yes, and where to say it. */
export function describeSet(proposals: Proposal[], page: string): string {
  const cautions = new Set(proposals.flatMap((proposal) => proposal.cautions ?? []));
  return [
    `In the app, and not saved until somebody says yes there: ${page}`,
    ...proposals.map(describeChange),
    ...cautions,
  ].join('\n');
}

type Named = Pick<Recipe, 'id' | 'name'>;
const withIds = (found: readonly Named[]) => found.map(({ id, name }) => `${name} (${id})`);

/** A draft made up because no assistant was connected to the app when it was asked for. */
interface MaybeExample {
  example?: boolean | undefined;
}

export function describeFound(
  recipes: readonly Named[],
  drafts: readonly (Named & MaybeExample)[],
): string {
  const waiting = drafts.map(({ id, name, example }) => ({
    ...{ id, name: example ? `Only an example: ${name}` : name },
  }));
  return [
    ...(recipes.length > 0
      ? withIds(recipes)
      : ['No saved recipe matches. Ask without text to see them all.']),
    ...(drafts.length > 0 ? ['Not saved yet:', ...withIds(waiting)] : []),
  ].join('\n');
}

const describeDone = ({ title, before, after }: DraftChanged['changes'][number]): string =>
  `${title}: ${[before && `was ${before}`, after ? `is now ${after}` : 'has gone'].filter(Boolean).join(', ')}.`;

interface ReadDraft extends Pick<Draft, 'flags'>, MaybeExample {
  changed?: DraftChanged | undefined;
  recipe: ReturnType<typeof forReadingOut>;
  page: string;
}

export function describeDraft({ recipe, example, flags, changed, page }: ReadDraft): string {
  return [
    `Not saved yet. Somebody saves it in the app: ${page}`,
    ...(example ? ['Made up as an example, so nobody should cook it.'] : []),
    describeRecipe(recipe),
    ...(changed ? ['Changed last, and can be put back in the app:'] : []),
    ...(changed?.changes ?? []).map(describeDone),
    ...flags.map(({ text }) => `To check: ${text}`),
  ].join('\n');
}

/** `better` is what would improve it, for the chat to put right. */
export const describeNew = (draft: ReadDraft, better: readonly Problem[]): string =>
  [
    describeDraft(draft),
    ...(better.length > 0 ? ['Put these right now, in one set, with change_draft:'] : []),
    ...better.map(({ path, message }) => `${path}: ${message}.`),
  ].join('\n');

const describeEater = ({ name, cannotHave, hasToBe }: Eater): string[] => [
  ...(cannotHave.length > 0 ? [`${name} cannot have ${cannotHave.join(', ')}.`] : []),
  ...(hasToBe.length > 0 ? [`For ${name} it has to be ${hasToBe.join(', ')}.`] : []),
];

export function describeFood(
  cupboard: Cupboard | null,
  frozen: readonly FrozenThing[],
  people: readonly Eater[],
): string {
  const names = (things: readonly { name: string }[]) => things.map(({ name }) => name).join(', ');
  return [
    cupboard
      ? `In the cupboard when somebody looked on ${cupboard.checkedOn}: ${names(cupboard.items)}.`
      : 'There is no list of what is in the cupboard.',
    frozen.length > 0 ? `In the freezer: ${names(frozen)}.` : 'Nothing is listed in the freezer.',
    ...people.flatMap(describeEater),
  ].join('\n');
}

function describeAllergen({ name, status, foods, canBeMadeWithout = [] }: AllergenAnswer): string {
  if (status === 'free') return `Somebody has checked it is free of ${name}.`;
  if (status === 'contains') {
    const contains = `It contains ${name}: ${foods.join(', ')}.`;
    if (canBeMadeWithout.length === 0) return contains;
    return `${contains} It could be made without another time, by doing all of this. ${canBeMadeWithout.join(' ')}`;
  }
  return `Nobody has checked it for ${name}, so do not call it free of ${name}.`;
}

export function describeRecipe(recipe: ReturnType<typeof forReadingOut>): string {
  const { name, serves, ingredients, steps, allergens } = recipe;
  return [
    `${name}, for ${serves}: ${ingredients.length} ingredients and ${steps.length} steps.`,
    ...allergens.map(describeAllergen),
  ].join(' ');
}

export function describeKitchen({ equipment, probes }: Kitchen): string {
  const names = equipment.map(({ id, label }) => label ?? id);
  return `The kitchen has: ${names.join(', ')}. Temperature probes: ${probes}.`;
}
