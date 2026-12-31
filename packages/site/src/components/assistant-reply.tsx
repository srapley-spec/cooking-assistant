import type { ComponentChildren } from 'preact';
import './assistant-card.css';
import { Button } from './button.tsx';
import { Caption } from './text.tsx';

/** Where one request to the assistant has got to. */
export type Exchange =
  | { state: 'idle' }
  /** `kept` once the Worker has the request and will do it whatever the page does. */
  | { state: 'waiting'; asked: string; kept?: true }
  /** `example` is a fixed reply, sent while no model is connected. It must never look real. */
  | { state: 'answered'; asked: string; reply: string; example: boolean }
  /** The words are still in the box, so they can be sent again. */
  | { state: 'failed'; problem: string };

interface AssistantReplyProps {
  exchange: Exchange;
  /** Said until the reply comes. */
  waiting: string;
  /** Said instead once the Worker has the request, where the person may then leave. */
  kept?: string;
  /** What to do about the reply, such as opening the draft it made. */
  next?: ComponentChildren;
  /** The button that starts afresh. */
  another: string;
  again: () => void;
}

function Reply({ exchange, waiting, kept = waiting, next, another, again }: AssistantReplyProps) {
  if (exchange.state === 'waiting') {
    return <p class="assistant__reply">{exchange.kept ? kept : waiting}</p>;
  }
  if (exchange.state !== 'answered') return null;
  return (
    <>
      <p class="assistant__reply">{exchange.reply}</p>
      {exchange.example && (
        <Caption>This is an example reply. No assistant is connected to the app yet.</Caption>
      )}
      <div class="assistant__next">
        {next}
        <Button onPress={again}>{another}</Button>
      </div>
    </>
  );
}

/** Always on the screen, even when empty, so that a screen reader hears the reply arrive. */
export function AssistantReply(props: AssistantReplyProps) {
  return (
    <div class="assistant__answer" role="status">
      <Reply {...props} />
    </div>
  );
}

export function AssistantProblem({ exchange }: { exchange: Exchange }) {
  return exchange.state === 'failed' ? <p class="assistant__problem">{exchange.problem}</p> : null;
}
