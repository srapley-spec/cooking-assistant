import type {
  AssistantJob,
  AssistantJobs,
  AssistantReply,
  JpegImage,
} from '@cooking-assistant/core';
import { useRef, useState } from 'preact/hooks';
import { askAssistant } from '../api/assistant.ts';
import type { AssistantCardProps } from '../components/assistant-card.tsx';
import type { Exchange } from '../components/assistant-reply.tsx';
import { problemText, type ProblemWords } from '../loading/problem-text.ts';
import { useServices } from '../services.ts';
import { ASSISTANT_PROBLEMS } from './words.ts';

/** What one card asks for, and what to say when the answer comes. */
export interface AssistantTask<J extends AssistantJob> {
  job: J;
  /** Worked out from the person's words when they press Send. */
  context: (text: string) => AssistantJobs[J];
  /** Sent with the words, and what to ask when there are pictures and no words. */
  pictures?: { images: JpegImage[]; ask: string } | null;
  /** The answer in a sentence, for the person. */
  inWords: (reply: AssistantReply) => string;
  /** What to say when it fails, where the usual words would mislead. */
  problems?: ProblemWords;
  /** Runs once the answer has arrived, to show what came with it. */
  onReply?: (reply: AssistantReply) => void;
}

export type Conversation = Pick<
  AssistantCardProps,
  'text' | 'setText' | 'canSend' | 'send' | 'again' | 'exchange'
> & {
  /** Sends these words, for a button that knows what to ask. */
  ask: (words: string) => void;
};

/** One request at a time to the in-app assistant. The words are kept if it fails. */
export function useAssistant<J extends AssistantJob>(task: AssistantTask<J>): Conversation {
  const { api } = useServices();
  const [text, setText] = useState('');
  const [exchange, setExchange] = useState<Exchange>({ state: 'idle' });
  /** Counts up when a new start is made, so that an answer to what came before is dropped. */
  const start = useRef(0);
  const { job, context, pictures, inWords, onReply, problems = ASSISTANT_PROBLEMS } = task;
  const asked = text.trim() || (pictures?.ask ?? '');

  async function send(words: string): Promise<void> {
    if (words === '' || exchange.state === 'waiting') return;
    const from = start.current;
    setExchange({ state: 'waiting', asked: words });
    try {
      const images = pictures?.images;
      const request = { job, text: words, context: context(words), ...(images && { images }) };
      const reply = await askAssistant(api, request, () => {
        if (start.current === from) setExchange({ state: 'waiting', asked: words, kept: true });
      });
      if (start.current !== from) return;
      const example = reply.example ?? false;
      setExchange({ state: 'answered', asked: words, reply: inWords(reply), example });
      onReply?.(reply);
    } catch (error) {
      if (start.current !== from) return;
      setExchange({ state: 'failed', problem: problemText(error, problems) });
    }
  }

  return {
    text,
    setText,
    canSend: asked !== '',
    send: () => void send(asked),
    ask: (words) => void send(words),
    again: () => {
      start.current += 1;
      setText('');
      setExchange({ state: 'idle' });
    },
    exchange,
  };
}
