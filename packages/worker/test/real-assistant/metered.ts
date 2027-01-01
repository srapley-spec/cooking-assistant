/**
 * A model that asks the run's meter before every call, and tells it what the call used. The meter
 * (tools/real-assistant/run.ts) holds the money rules. A call it refuses is never made.
 */
import type { Model } from '../../assistant/model.ts';

/** Thrown in place of a call the cap refused, so that it is never read as an assistant's fault. */
export const STOPPED_BY_CAP = 'STOPPED BY THE CAP';

type Fetch = typeof fetch;

/**
 * Runs `work` with the real outside world in place of whatever a test has put there. The pretend
 * GitHub answers every address, and would answer for the model too.
 */
async function withOutside<T>(outside: Fetch, work: () => Promise<T>): Promise<T> {
  const pretend = globalThis.fetch;
  globalThis.fetch = outside;
  try {
    return await work();
  } finally {
    globalThis.fetch = pretend;
  }
}

/** `outside` is the way out to the meter and the model: the real `fetch`, taken before any test replaced it. */
export function metered(meterUrl: string, inner: Model, outside: Fetch = globalThis.fetch): Model {
  const post = (path: string, body: object): Promise<Response> =>
    outside(`${meterUrl}${path}`, { method: 'POST', body: JSON.stringify(body) });
  return {
    isExample: inner.isExample,
    async ask(env, request) {
      const id = crypto.randomUUID();
      const { instructions, input, answerSchema, maxOutputTokens } = request;
      const inputCharacters = [instructions, input, JSON.stringify(answerSchema)].join('').length;
      const allowed = await post('/may', { id, inputCharacters, maxOutputTokens });
      if (!allowed.ok) throw new Error(STOPPED_BY_CAP);
      const reply = await withOutside(outside, () => inner.ask(env, request));
      await post('/used', { id, ...reply.usage });
      return reply;
    },
  };
}
