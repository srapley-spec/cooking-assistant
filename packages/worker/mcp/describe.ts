/** The cook in a few plain sentences, for an assistant to read aloud from. Pure. */
import {
  attentionAt,
  currentAndNext,
  isWaitingForProbe,
  type CookState,
  type CookStep,
  type ProbeState,
} from '@cooking-assistant/core';
import { MINUTE } from '../live/time.ts';

function fromNow(time: string, now: string): string {
  const minutes = Math.round((Date.parse(time) - Date.parse(now)) / MINUTE);
  if (minutes === 0) return 'now';
  const size = `${Math.abs(minutes)} minute${Math.abs(minutes) === 1 ? '' : 's'}`;
  return minutes > 0 ? `in ${size}` : `${size} ago`;
}

function ending(step: CookStep, now: string): string {
  if (isWaitingForProbe(step)) return 'until its probe reaches target';
  return `ends ${fromNow(step.end, now)}`;
}

function describeProbe({ number, label, value, target, stale }: ProbeState): string {
  if (value === null) return `Probe ${number}, ${label}: no reading yet, target ${target}°C.`;
  const age = stale ? ' This reading is old: check by hand.' : '';
  return `Probe ${number}, ${label}: ${value}°C, target ${target}°C.${age}`;
}

export function describeCook(state: CookState): string {
  const { steps, now } = state;
  const find = (id: string) => steps.find((step) => step.id === id);
  const unconfirmed = state.unconfirmed
    .map(find)
    .filter((step) => step !== undefined)
    .map((step) => `Not confirmed: ${step.text}, due ${fromNow(attentionAt(step), now)}.`);
  const { next } = currentAndNext(steps);
  return [
    ...(state.finished ? ['This cook has ended.'] : []),
    ...unconfirmed,
    ...(state.degraded ? ['The house has stopped sending temperatures. Check by hand.'] : []),
    ...steps.filter(({ status }) => status === 'due').map(({ text }) => `To do now: ${text}.`),
    ...steps
      .filter(({ status }) => status === 'under-way')
      .map((step) => `Under way: ${step.text}, ${ending(step, now)}.`),
    ...(next ? [`Next: ${next.text}, ${fromNow(next.start, now)}.`] : []),
    ...state.probes.map(describeProbe),
    ...state.ovens
      .filter(({ matches }) => matches === false)
      .map(({ id }) => `The ${id} is not set to what the step needs.`),
    ...state.courses.map(({ name, serveAt }) => `${name} is served ${fromNow(serveAt, now)}.`),
  ].join('\n');
}
