import { BACKGROUND_JOBS, type Work } from '@cooking-assistant/core';
import { useCallback, useEffect, useRef } from 'preact/hooks';
import { ApiFailure } from '../api/client.ts';
import { dismissWork, getUnfinished } from '../api/work.ts';
import { asSaid, problemText, type ProblemWords } from '../loading/problem-text.ts';
import { useLoaded, whenReady } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';
import { ASSISTANT_PROBLEMS } from './words.ts';

type Job = (typeof BACKGROUND_JOBS)[number];

export interface WorkRow {
  id: string;
  /** What was asked, in a few words. */
  title: string;
  detail: string;
}

export interface FailedRow extends WorkRow {
  dismiss: () => void;
}

export interface WorkInHand {
  working: WorkRow[];
  failed: FailedRow[];
}

/** How often a page showing work being done looks again. */
const LOOK_EVERY_MS = 4_000;

const DOING: Record<Job, string> = {
  capture: 'Being read now',
  invent: 'Being written now',
  'change-draft': 'The change to this draft is being worked out now',
  'change-recipe': 'The changes are being worked out now',
};
const WHAT: Record<Job, string> = {
  capture: 'Reading this did not work.',
  invent: 'Writing this did not work.',
  'change-draft': 'Changing this draft did not work.',
  'change-recipe': 'Working out these changes did not work.',
};

/** The Worker's own words say why it stopped, which a page that was not waiting cannot know. */
const WHY: ProblemWords = {
  ...ASSISTANT_PROBLEMS,
  ...{ unavailable: asSaid, 'not-found': asSaid, conflict: asSaid },
};
type Problem = Extract<Work, { state: 'failed' }>['problem'];
const why = ({ code, message, details }: Problem): string =>
  problemText(new ApiFailure(code, message, details), WHY);

const NOTHING: Work[] = [];
const isJob = (job: string): job is Job => (BACKGROUND_JOBS as readonly string[]).includes(job);
const wordsFor = (words: Record<Job, string>, job: Work['job']): string =>
  words[isJob(job) ? job : 'invent'];

/**
 * What the assistant is doing in the background and what failed. While something is being done
 * the page looks again every few seconds, and `onDone` runs when something finishes, so that
 * what came of it can be shown.
 */
export function useWork(onDone: () => void): WorkInHand {
  const { api } = useServices();
  const load = useCallback(() => getUnfinished(api), [api]);
  const { state, reload } = useLoaded(load, { keep: true });
  const work = whenReady(state) ?? NOTHING;
  const working = work.filter((one) => one.state === 'working');
  const before = useRef(0);

  useEffect(() => {
    if (working.length < before.current) onDone();
    before.current = working.length;
    if (working.length === 0) return undefined;
    const timer = setInterval(reload, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [working.length, onDone, reload]);

  return {
    working: working.map(({ id, asked, job }) => ({
      ...{ id, title: asked, detail: wordsFor(DOING, job) },
    })),
    failed: work.flatMap((one) =>
      one.state === 'failed'
        ? [
            {
              ...{ id: one.id, title: one.asked },
              detail: `${wordsFor(WHAT, one.job)} ${why(one.problem)}`,
              dismiss: () => void dismissWork(api, one.id).then(reload, reload),
            },
          ]
        : [],
    ),
  };
}
