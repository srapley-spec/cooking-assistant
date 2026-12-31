/** What the assistant is doing in the background, and what came of it. */
import type { AssistantReply, Work } from '@cooking-assistant/core';
import { ApiFailure, type ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;

/** Sent with a job that takes minutes: the answer may be something to ask about later. */
export const WILL_COME_BACK = { Prefer: 'respond-async' };

/** How often a page that is waiting asks whether it is done. */
export const ASK_EVERY_MS = 2_000;

const at = (id: string): string => `/assistant/work/${encodeURIComponent(id)}`;
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export const getWork = (api: Asker, id: string): Promise<Work> => api.ask('GET', at(id));

/** What is being done now, and what failed and has not been dismissed. */
export async function getUnfinished(api: Asker): Promise<Work[]> {
  const { work } = await api.ask<{ work: Work[] }>('GET', '/assistant/work');
  return work;
}

export const dismissWork = (api: Asker, id: string): Promise<void> => api.ask('DELETE', at(id));

type Problem = Extract<Work, { state: 'failed' }>['problem'];
type Seen = { reply: AssistantReply } | { problem: Problem } | 'working';

/** The only refusals that say something final: the work has gone, or the device is signed out. */
const FINAL: readonly string[] = ['not-found', 'unauthorised'];

/**
 * One look. Anything else that goes wrong with the look itself (no connection, the Worker
 * restarting) says nothing about the work, so it counts as still being done.
 */
async function look(api: Asker, id: string): Promise<Seen> {
  const work = await getWork(api, id).catch((error: unknown) => {
    if (error instanceof ApiFailure && FINAL.includes(error.code)) throw error;
    return null;
  });
  if (work === null || work.state === 'working') return 'working';
  return work.state === 'done' ? { reply: work.reply as AssistantReply } : work;
}

/**
 * Waits for work to be done, and fails as the request would have. It never gives up because
 * looks fail: a phone that was locked, or has no signal, has lost touch with work that goes on,
 * and saying it failed would invite the person to ask for it a second time.
 */
export async function whenDone(api: Asker, id: string): Promise<AssistantReply> {
  for (;;) {
    await pause(ASK_EVERY_MS);
    const seen = await look(api, id);
    if (seen === 'working') continue;
    if ('reply' in seen) return seen.reply;
    const { code, message, details } = seen.problem;
    throw new ApiFailure(code, message, details);
  }
}
