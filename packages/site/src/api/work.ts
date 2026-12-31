/** What the assistant is doing in the background, and what came of it. */
import type { AssistantReply, Work } from '@cooking-assistant/core';
import { ApiFailure, type ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;

/** Sent with a job that takes minutes: the answer may be something to ask about later. */
export const WILL_COME_BACK = { Prefer: 'respond-async' };

/** How often a page that is waiting asks whether it is done. */
export const ASK_EVERY_MS = 2_000;
/** How long a page goes on asking with no answer at all. The work goes on regardless. */
const SILENCE_LIMIT_MS = 120_000;

const at = (id: string): string => `/assistant/work/${encodeURIComponent(id)}`;
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export const getWork = (api: Asker, id: string): Promise<Work> => api.ask('GET', at(id));

/** What is being done now, and what failed and has not been dismissed. */
export async function getUnfinished(api: Asker): Promise<Work[]> {
  const { work } = await api.ask<{ work: Work[] }>('GET', '/assistant/work');
  return work;
}

export const dismissWork = (api: Asker, id: string): Promise<void> => api.ask('DELETE', at(id));

type Seen = { reply: AssistantReply } | 'working' | 'silent';

/** One look. A problem kept with the work is thrown, as the request would have thrown it. */
async function look(api: Asker, id: string): Promise<Seen> {
  const work = await getWork(api, id).catch((error: unknown) => {
    if (error instanceof ApiFailure && error.code === 'offline') return null;
    throw error;
  });
  if (work === null) return 'silent';
  if (work.state === 'working') return 'working';
  if (work.state === 'done') return { reply: work.reply as AssistantReply };
  const { code, message, details } = work.problem;
  throw new ApiFailure(code, message, details);
}

/**
 * Waits for work to be done, and fails as the request would have. A lost connection is waited
 * out for a while, because the work does not need this page.
 */
export async function whenDone(api: Asker, id: string): Promise<AssistantReply> {
  let heard = Date.now();
  for (;;) {
    await pause(ASK_EVERY_MS);
    const seen = await look(api, id);
    if (typeof seen === 'object') return seen.reply;
    if (seen === 'working') heard = Date.now();
    else if (Date.now() - heard > SILENCE_LIMIT_MS) throw new ApiFailure('offline', 'No answer.');
  }
}
