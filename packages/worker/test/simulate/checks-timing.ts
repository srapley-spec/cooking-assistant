/** What a simulated cook has to show about alerts, timers, probes and the end. */
import type { CookStep } from '@cooking-assistant/core';
import { last, type Check, type Moment, type Transcript } from './transcript.ts';

const MAX_ALERTS_A_STEP = 2;
const PROBE_MINUTES = 2;
const LATE_MINUTES = 10;
const OK = 200;

const isTimed = ({ kind }: CookStep) => kind !== 'action';
const isRunning = ({ status }: CookStep) =>
  status === 'under-way' || status === 'overdue-unconfirmed';

/** The minute the cook said each step was done. */
function markedAt({ moments }: Transcript): Map<string, number> {
  return new Map(moments.flatMap(({ minute, marked }) => marked.map((id) => [id, minute])));
}

const stepsOf = ({ first }: Transcript) => new Map(first.steps.map((step) => [step.id, step]));

export const noKitchenWarning: Check = ({ moments }) => {
  const quiet = moments.filter(({ state }) => state.degraded);
  const from = quiet[0]?.minute;
  return from === undefined
    ? []
    : [`It said the kitchen had gone quiet for ${quiet.length} minutes, first in minute ${from}`];
};

export const alertsForTimersOnly: Check = (transcript) => {
  const steps = stepsOf(transcript);
  return transcript.moments.flatMap(({ minute, sounded }) =>
    sounded
      .filter(({ stepIds }) => stepIds.every((id) => steps.get(id)?.kind === 'action'))
      .map(({ text }) => `Minute ${minute}: "${text}"`),
  );
};

export const alertSaidOnce: Check = ({ moments }) => {
  const times = new Map<string, number>();
  for (const { sounded } of moments) {
    for (const id of sounded.flatMap(({ stepIds }) => stepIds)) {
      times.set(id, (times.get(id) ?? 0) + 1);
    }
  }
  return [...times]
    .filter(([, count]) => count > MAX_ALERTS_A_STEP)
    .map(([id, count]) => `"${id}" was alerted ${count} times`);
};

/** The steps a step needs that the cook had not said were done at this moment. */
function stillNeeded(step: CookStep, { state }: Moment): string[] {
  const open = state.steps.filter(({ status }) => status !== 'done' && status !== 'skipped');
  return open.filter(({ id }) => step.after?.includes(id)).map(({ id }) => id);
}

export const timerWaits: Check = ({ moments }) => {
  const found = new Map<string, string>();
  for (const moment of moments) {
    for (const step of moment.state.steps.filter((one) => isTimed(one) && isRunning(one))) {
      const needed = stillNeeded(step, moment);
      if (needed.length > 0 && !found.has(step.id)) {
        found.set(
          step.id,
          `Minute ${moment.minute}: "${step.text}" was running with "${needed.join('", "')}" still to do`,
        );
      }
    }
  }
  return [...found.values()];
};

/** Whether an alert naming this step sounded once its time was up. */
const wasTold = (id: string, { moments }: Transcript): boolean =>
  moments.some(({ state, sounded }) => {
    const step = state.steps.find((one) => one.id === id);
    const isUp = step !== undefined && step.end <= state.now;
    return isUp && sounded.some(({ stepIds }) => stepIds.includes(id));
  });

export const timerEndTold: Check = (transcript) =>
  transcript.first.steps
    .filter(({ kind }) => kind === 'fixed' || kind === 'hold')
    .filter(({ id }) => !wasTold(id, transcript))
    .map(({ text }) => `Nothing told the cook that "${text}" had ended`);

export const timersRunFull: Check = (transcript) => {
  const marked = markedAt(transcript);
  return transcript.first.steps
    .filter(({ kind }) => kind === 'fixed')
    .flatMap((step) => {
      const ready = Math.max(0, ...(step.after ?? []).map((id) => marked.get(id) ?? 0));
      const ran = (marked.get(step.id) ?? Infinity) - ready;
      const length = step.minutes?.min ?? 0;
      return ran + 1 < length
        ? [`"${step.text}" ran ${ran} minutes after the cook was ready, not ${length}`]
        : [];
    });
};

export const hotPanNeverWaits: Check = ({ moments }) => {
  const hot = moments.find(({ state }) => state.steps.some((s) => isTimed(s) && isRunning(s)));
  const open = hot?.state.steps.filter(
    ({ kind, status }) => kind === 'action' && status !== 'done' && status !== 'skipped',
  );
  return (open ?? []).map(
    ({ text }) => `Minute ${hot?.minute ?? 0}: the pan was on with "${text}" still to do`,
  );
};

export const probeEndsStep: Check = (transcript) => {
  const marked = markedAt(transcript);
  return Object.entries(transcript.crossed).flatMap(([id, crossedAt]) => {
    const readyAt = marked.get(id) ?? Infinity;
    const isTold = transcript.moments.some(
      ({ minute, sounded }) =>
        minute >= crossedAt &&
        minute <= crossedAt + PROBE_MINUTES &&
        sounded.some(({ stepIds }) => stepIds.includes(id)),
    );
    return [
      ...(readyAt - crossedAt > PROBE_MINUTES
        ? [`"${id}" was ready ${readyAt - crossedAt} minutes after its probe got there`]
        : []),
      ...(isTold ? [] : [`Nothing told the cook that "${id}" had reached its temperature`]),
    ];
  });
};

export const meatRests: Check = (transcript) => {
  const marked = markedAt(transcript);
  return transcript.first.steps
    .filter(({ kind, after }) => kind === 'hold' && after?.some((id) => id in transcript.crossed))
    .flatMap((rest) => {
      const from = Math.max(...(rest.after ?? []).map((id) => marked.get(id) ?? 0));
      const rested = (marked.get(rest.id) ?? Infinity) - from;
      const least = rest.minutes?.min ?? 0;
      return rested + 1 < least ? [`"${rest.text}" lasted ${rested} minutes, not ${least}`] : [];
    });
};

export const onTime: Check = (transcript) => {
  const end = transcript.moments.at(-1)?.minute ?? 0;
  const late = end - transcript.meal.eatAfterMinutes;
  return late > LATE_MINUTES
    ? [`The last step was done ${late} minutes after the time to eat`]
    : [];
};

export const finishes: Check = (transcript) => {
  const { steps, unconfirmed } = last(transcript);
  const open = steps.filter(({ status }) => status !== 'done' && status !== 'skipped');
  return [
    ...open.map(({ text }) => `"${text}" was never done`),
    ...unconfirmed.map((id) => `"${id}" was left unconfirmed`),
    ...(transcript.finishStatus === OK
      ? []
      : [`Ending the cook answered ${transcript.finishStatus}`]),
  ];
};
