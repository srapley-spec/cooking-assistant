import {
  answerInWords,
  askToWrite,
  type AssistantJobs,
  type AssistantReply,
  type HowMuchWanted,
  type MealIdea,
  type Said,
} from '@cooking-assistant/core';
import { useCallback, useState } from 'preact/hooks';
import { askAssistant } from '../api/assistant.ts';
import { ASSISTANT_PROBLEMS } from '../assistant/words.ts';
import { problemText } from '../loading/problem-text.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { useServices, type Services } from '../services.ts';
import { messagesLeft, NEW_TALK, type Talk, type Turn } from './kept-talk.ts';
import { useResumed, withoutWriting, YOUR_RECIPE, type Doing } from './use-resumed.ts';

export type { Doing };

export interface TalkPage {
  talk: Talk;
  doing: Doing;
  isBusy: boolean;
  /** How many more messages this conversation has room for. */
  left: number;
  text: string;
  setText: (text: string) => void;
  /** Puts words in an empty box, unless this conversation has asked that already. */
  offer: (words: string) => void;
  setEating: (ids: string[]) => void;
  suggest: () => void;
  /** Has so much of a recipe written for an idea, or without one for what is in the box. */
  write: (howMuch: HowMuchWanted, idea?: MealIdea) => void;
  startAgain: () => void;
}

const NO_DRAFT = 'No recipe came back. Try again, or say it another way.';

const asSaid = ({ asked, answer, ideas }: Turn): Said[] => [
  { by: 'person', text: asked },
  { by: 'assistant', text: answerInWords(answer, ideas) },
];

function contextOf({ eating, turns }: Talk): AssistantJobs['ideas'] {
  return {
    ...(eating.length > 0 && { coming: { ids: eating, others: 0 } }),
    ...(turns.length > 0 && { said: turns.flatMap(asSaid) }),
  };
}

const asTurn = (asked: string, { answer = '', ideas = [], example = false }: AssistantReply) => ({
  ...{ asked, answer, ideas, example },
});

/** What is being typed. */
function useBox(kept: Services['talk']) {
  const [text, setText] = useState('');
  const offer = useCallback(
    (words: string) => {
      const isAsked = kept.read()?.turns.some((turn) => turn.asked === words);
      if (!isAsked) setText((now) => now || words);
    },
    [kept],
  );
  return { text, setText, offer };
}

/**
 * Has the recipe written. What to ask about is kept meanwhile, so that coming back to the page
 * waits for this recipe and does not ask for it again.
 */
function invent(
  { api, kept }: { api: Services['api']; kept: Services['talk'] },
  talk: Talk,
  { text, howMuch, name }: { text: string; howMuch: HowMuchWanted; name: string },
  onKept: () => void,
): Promise<AssistantReply> {
  const started = (work: string) => {
    kept.write({ ...talk, writing: { work, name } });
    onKept();
  };
  const request = { job: 'invent', text, context: { ...contextOf(talk), howMuch } } as const;
  return askAssistant(api, request, started).finally(() => kept.write(talk));
}

/** Talks over what to cook. It ends by opening a draft, and only the draft's screen can save one. */
export function useTalk(): TalkPage {
  const { api, address, talk: kept } = useServices();
  const [talk, setTalk] = useState(() => withoutWriting(kept.read() ?? NEW_TALK));
  const { text, setText, offer } = useBox(kept);
  const [doing, setDoing] = useResumed(talk);
  const isBusy = doing.state === 'thinking' || doing.state === 'writing';
  const asked = text.trim();

  const keep = (next: Talk): void => {
    kept.write(next);
    setTalk(next);
  };
  /** The words come back, unless something else was typed meanwhile. */
  const fail = (problem: string): void => {
    setText((now) => now || asked);
    setDoing({ state: 'failed', problem });
  };
  async function run(now: Doing, request: () => Promise<void>): Promise<void> {
    if (isBusy) return;
    setDoing(now);
    setText('');
    try {
      await request();
    } catch (error) {
      fail(problemText(error, ASSISTANT_PROBLEMS));
    }
  }

  const suggest = () =>
    run({ state: 'thinking', asked }, async () => {
      const context = contextOf(talk);
      const reply = await askAssistant(api, { job: 'ideas', text: asked, context });
      keep({ ...talk, turns: [...talk.turns, asTurn(asked, reply)] });
      setDoing({ state: 'idle' });
    });

  const write = (howMuch: HowMuchWanted, idea?: MealIdea) => {
    const writing = { state: 'writing', asked: idea ? null : asked, idea: idea ?? null } as const;
    return run(writing, async () => {
      const text = idea ? askToWrite(idea) : asked;
      const wanted = { text, howMuch, name: idea?.name ?? YOUR_RECIPE };
      const { draft } = await invent({ api, kept }, talk, wanted, () =>
        setDoing({ ...writing, kept: true }),
      );
      if (draft) address.go(withQuery(ROUTES.drafts, { id: draft.id }));
      else fail(NO_DRAFT);
    });
  };

  return {
    ...{ talk, doing, isBusy, left: messagesLeft(talk), text, setText, offer },
    setEating: (eating) => setTalk({ ...talk, eating }),
    suggest: () => {
      if (asked !== '') void suggest();
    },
    write: (howMuch, idea) => {
      if (idea || asked !== '') void write(howMuch, idea);
    },
    startAgain: () => {
      keep(NEW_TALK);
      setText('');
      setDoing({ state: 'idle' });
    },
  };
}
