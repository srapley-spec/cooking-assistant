/**
 * Seeing and changing the cook in progress. A change applies at once, because the cook asked for it
 * aloud. It is marked as the assistant's until a person confirms or undoes it.
 */
import type { CookState } from '@cooking-assistant/core';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { ApiError } from '../api/api-error.ts';
import * as shapes from '../api/shapes.ts';
import type { CookObject } from '../live/cook-object.ts';
import { unwrap } from '../live/outcome.ts';
import { activeCook, cookObject } from '../store/cooks.ts';
import { CHANGES, offer, READS, say, type Caller } from './answer.ts';
import { describeCook, describeCurve, describeMark, describeProbe, fromNow } from './describe.ts';

type Cook = DurableObjectStub<CookObject>;
const actor = 'assistant';
const stepId = z.string().min(1).describe('The id of the step or timer, from get_cook_state.');

function findStep({ steps }: CookState, id: string) {
  const step = steps.find((item) => item.id === id);
  if (!step) throw new ApiError('not-found', 'That step is not in this cook.');
  return step;
}

function withCook(work: (cook: Cook) => Promise<CallToolResult>, { env }: Caller) {
  return async () => {
    const cook = await activeCook(env);
    return cook ? work(cookObject(env, cook.id)) : say('Nothing is being cooked at the moment.');
  };
}

function offerSeeing(server: McpServer, caller: Caller) {
  offer(server, 'get_cook_state', {
    title: 'See the cook',
    description:
      'What is happening in the kitchen right now: steps nobody has confirmed, what to do now, ' +
      'what is under way and when it ends, what is next, and the temperatures. The `ingredients` of ' +
      'a step are what it uses, already scaled for the people eating. With `shared` or `batches` ' +
      'the quantity is the total for several steps or for every batch: say it is the total, never ' +
      'that it all goes into one step. `again` means an earlier step used it too.',
    inputSchema: z.object({}),
    annotations: READS,
    run: withCook(async (cook) => {
      const state = unwrap(await cook.state());
      return say(describeCook(state), state);
    }, caller),
  });
  offer(server, 'get_probe_history', {
    title: 'See how a temperature has changed',
    description:
      'Every reading one probe has taken in this cook, at most one a minute, and when it is ' +
      'expected to reach its target. The forecast is null when there is none: do not make one up.',
    inputSchema: shapes.typedReading.pick({ probe: true }),
    annotations: READS,
    run: ({ probe }) =>
      withCook(async (cook) => {
        const curves = unwrap(await cook.curves()).curves.filter(({ number }) => number === probe);
        const { now, probes } = unwrap(await cook.state());
        const found = probes.find(({ number }) => number === probe);
        if (!found) throw new ApiError('not-found', `Probe ${probe} is not used in this cook.`);
        const words = [describeProbe(found, now), ...curves.flatMap(describeCurve)];
        return say(words.join('\n'), { curves, forecast: found.forecast });
      }, caller)(),
  });
}

function offerTimers(server: McpServer, caller: Caller) {
  offer(server, 'start_timer', {
    title: 'Start a timer',
    description:
      'Starts a timer on every device in the kitchen. Only when the person asks for one. ' +
      'The text says what to do when it ends, for example "Take the peas off the heat".',
    inputSchema: shapes.timer,
    annotations: CHANGES,
    run: (request) =>
      withCook(async (cook) => {
        const added = unwrap(await cook.addTimer({ ...request, actor }));
        return say(`Started: ${request.text}, ${request.minutes} minutes.`, added.timer);
      }, caller)(),
  });
  offer(server, 'change_timer', {
    title: 'Change a timer',
    description:
      'Makes a running timer end the given number of minutes from now, not from when it began. ' +
      'Only when the person asks.',
    inputSchema: shapes.timerChange.extend({ id: stepId }),
    annotations: CHANGES,
    run: ({ id, minutes }) =>
      withCook(async (cook) => {
        const state = unwrap(await cook.changeTimer({ timerId: id, minutes, actor }));
        const timer = findStep(state, id);
        return say(`Changed: ${timer.text}, ends ${fromNow(timer.end, state.now)}.`, timer);
      }, caller)(),
  });
}

/** What is no longer safe to eat because this step was skipped. */
const unsafeWithout = ({ problems }: CookState, id: string): string[] =>
  problems
    .filter(({ kind, stepIds }) => kind === 'not-seared' && stepIds[0] === id)
    .map(({ message }) => message);

function offerPlanChanges(server: McpServer, caller: Caller) {
  offer(server, 'mark_step', {
    title: 'Mark a step',
    description:
      'Marks a step done or skipped, or takes the mark off again with "undo". Only when the ' +
      'person says they have done or are skipping it, never because its time has passed.',
    inputSchema: shapes.mark.pick({ mark: true }).extend({ id: stepId }),
    annotations: CHANGES,
    run: ({ id, mark }) =>
      withCook(async (cook) => {
        const request = { stepId: id, mark, by: caller.person, actor } as const;
        const state = unwrap(await cook.mark(request));
        const step = findStep(state, id);
        return say([describeMark(step), ...unsafeWithout(state, id)].join(' '), step);
      }, caller)(),
  });
  offer(server, 'shift_schedule', {
    title: 'Move the schedule',
    description:
      'Moves everything that has not started, and the time to eat, by some minutes: later when ' +
      'the number is positive, earlier when it is negative. Only when the person asks.',
    inputSchema: shapes.shift,
    annotations: CHANGES,
    run: ({ minutes }) =>
      withCook(async (cook) => {
        const { state, moved } = unwrap(await cook.shift({ minutes, actor }));
        const { courses, now } = state;
        const steps = state.steps.filter(({ id }) => moved.includes(id));
        const served = courses.map((it) => `${it.name} is now served ${fromNow(it.serveAt, now)}.`);
        const words = [`Steps with new times: ${moved.length}.`, ...served];
        return say(words.join(' '), { steps, courses });
      }, caller)(),
  });
}

export function offerCookTools(server: McpServer, caller: Caller) {
  offerSeeing(server, caller);
  offerTimers(server, caller);
  offerPlanChanges(server, caller);
}
