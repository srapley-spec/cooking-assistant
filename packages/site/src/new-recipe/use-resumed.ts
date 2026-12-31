import type { MealIdea } from '@cooking-assistant/core';
import { useEffect, useState } from 'preact/hooks';
import { getDraft } from '../api/assistant.ts';
import { whenDone } from '../api/work.ts';
import { ASSISTANT_PROBLEMS } from '../assistant/words.ts';
import { problemText } from '../loading/problem-text.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices, type Services } from '../services.ts';
import type { Talk } from './kept-talk.ts';

/** One request at a time. `writing` has no idea when the first message asked for the recipe. */
export type Doing =
  | { state: 'idle' }
  | { state: 'thinking'; asked: string }
  /** `kept` once the Worker has the request and will write the recipe whatever the page does. */
  | { state: 'writing'; asked: string | null; idea: MealIdea | null; name?: string; kept?: true }
  | { state: 'failed'; problem: string };

export const YOUR_RECIPE = 'Your recipe';

export const withoutWriting = ({ eating, turns }: Talk): Talk => ({ eating, turns });

const IDLE: Doing = { state: 'idle' };

/**
 * Waits for the recipe, then says where its draft is: null when it has gone, because it was
 * saved or thrown away from somewhere else meanwhile.
 */
async function written({ api }: Pick<Services, 'api'>, work: string): Promise<string | null> {
  const { draft } = await whenDone(api, work);
  if (!draft) return null;
  const isThere = await getDraft(api, draft.id).then(
    () => true,
    () => false,
  );
  return isThere ? withQuery(ROUTES.drafts, { id: draft.id }) : null;
}

/**
 * What the page is doing. It starts by waiting for a recipe that was being written when the
 * page was last open, and opens it when it is there, as it would have had the person stayed.
 */
export function useResumed(talk: Talk): [Doing, (doing: Doing) => void] {
  const { api, address, talk: kept } = useServices();
  const [mark] = useState(() => kept.read()?.writing);
  const [doing, setDoing] = useState<Doing>(
    mark ? { state: 'writing', asked: null, idea: null, name: mark.name, kept: true } : IDLE,
  );

  useEffect(() => {
    if (!mark) return;
    const forget = () => kept.write(withoutWriting(kept.read() ?? talk));
    written({ api }, mark.work).then(
      (draft) => {
        forget();
        if (draft) address.go(draft);
        else setDoing(IDLE);
      },
      (error: unknown) => {
        forget();
        setDoing({ state: 'failed', problem: problemText(error, ASSISTANT_PROBLEMS) });
      },
    );
    // Once, for the recipe that was being written when the page opened.
  }, []);

  return [doing, setDoing];
}
