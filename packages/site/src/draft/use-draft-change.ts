/** Talking a draft over with the assistant before it is saved: "I have plain flour, no self-raising". */
import type { AssistantReply, DraftChanged, Said } from '@cooking-assistant/core';
import type { RefObject } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { getDraft, putDraftBack } from '../api/assistant.ts';
import { ApiFailure } from '../api/client.ts';
import { whenDone } from '../api/work.ts';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { ASSISTANT_PROBLEMS } from '../assistant/words.ts';
import { asSaid, problemText, type ProblemWords } from '../loading/problem-text.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import type { Kept } from '../live/kept.ts';
import type { DraftEditor } from './use-draft-page.ts';

const PROBLEMS: ProblemWords = {
  ...ASSISTANT_PROBLEMS,
  ...{ 'not-found': asSaid, invalid: asSaid, conflict: asSaid },
};

export interface DraftChange {
  conversation: Conversation;
  /** Where the conversation is, under the recipe it is about. */
  place: RefObject<HTMLDivElement | null>;
  goToTalk: () => void;
  /** A change asked for before the page was last left is still being worked out. */
  resuming: boolean;
  /** The draft is about to be replaced, so nothing in it can be corrected or saved meanwhile. */
  busy: boolean;
  problem: string | null;
  changed: DraftChanged | undefined;
  /** The whole conversation, oldest first. */
  said: Said[];
  /** Takes the last change back. */
  putBack: () => void;
}

/** The work that will change this draft, while this device waits for it. */
function useWaitingFor(id: string) {
  const { keep } = useServices();
  return useMemo(() => keep<string>(`draft-change-${id}`), [keep, id]);
}

/** Waits for a change asked for before the page was last left, then shows it. */
function useResumed(waitingFor: Kept<string>, show: () => Promise<void>) {
  const { api } = useServices();
  const [resuming, setResuming] = useState(() => waitingFor.read() !== null);
  const [lost, setLost] = useState<string | null>(null);

  useEffect(() => {
    const work = waitingFor.read();
    if (work === null) return;
    whenDone(api, work)
      .then(show)
      .catch((error: unknown) => {
        waitingFor.clear();
        // Finished so long ago that nobody remembers it. The draft on the screen has it.
        if (error instanceof ApiFailure && error.code === 'not-found') return;
        setLost(problemText(error, PROBLEMS));
      })
      .finally(() => setResuming(false));
    // Once, for what was being worked out when the page opened.
  }, []);

  return { resuming, lost };
}

/**
 * The change goes into the draft on the server whatever the page does, so a page that was left
 * finds it there. One that comes back too soon waits, and then shows it.
 */
export function useDraftChange(
  id: string,
  { content, take, changed, revision, said, hear }: DraftEditor,
): DraftChange {
  const { api } = useServices();
  const waitingFor = useWaitingFor(id);
  const place = useRef<HTMLDivElement | null>(null);
  const { saving, problem, run } = useSaving();

  const goToTalk = () => place.current?.scrollIntoView();

  const show = async () => {
    take(await getDraft(api, id));
    waitingFor.clear();
  };

  const listen = async () => {
    hear((await getDraft(api, id)).said ?? []);
    waitingFor.clear();
  };

  const { resuming, lost } = useResumed(waitingFor, show);

  const conversation = useAssistant({
    job: 'change-draft',
    context: () => ({ draft: id, revision, ...content }),
    inWords: ({ answer = '' }) => answer,
    problems: PROBLEMS,
    onKept: (work) => waitingFor.write(work),
    onReply: async (reply: AssistantReply) => {
      if (reply.draft) await show();
      else await listen();
      // What was said is in the conversation now, so the box is ready for the next thing.
      conversation.again();
    },
  });

  return {
    conversation: {
      ...conversation,
      ask: (words) => {
        // Kept in the box, so that they can be sent again if this fails.
        conversation.setText(words);
        conversation.ask(words);
        goToTalk();
      },
    },
    place,
    goToTalk,
    resuming,
    busy: resuming || saving || conversation.exchange.state === 'waiting',
    problem: lost ?? problem,
    changed,
    said,
    putBack: () =>
      void run(async () => {
        await putDraftBack(api, id, revision);
        await show();
      }),
  };
}
