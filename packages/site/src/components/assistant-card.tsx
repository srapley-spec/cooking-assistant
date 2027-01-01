import type { ComponentChildren } from 'preact';
import './assistant-card.css';
import { AssistantProblem, AssistantReply, type Exchange } from './assistant-reply.tsx';
import { SubmitButton } from './button.tsx';
import { Card } from './card.tsx';
import { Form } from './form.tsx';
import { Caption, CardTitle, Label } from './text.tsx';
import { TextArea } from './text-area.tsx';

export interface AssistantCardProps {
  title: string;
  placeholder: string;
  /** What it can already see, so the person need not repeat it. */
  has: string;
  text: string;
  setText: (text: string) => void;
  canSend: boolean;
  send: () => void;
  again: () => void;
  exchange: Exchange;
  /** Said while waiting, once the Worker will do it whatever the page does. */
  kept?: string;
  /** More to send with the words, such as a photo. */
  children?: ComponentChildren;
  /** What to do about the reply, such as opening the draft it made. */
  next?: ComponentChildren;
}

function Ask(props: AssistantCardProps) {
  const { placeholder, has, text, setText, canSend, send, exchange, children } = props;
  return (
    <Form onSubmit={send}>
      <TextArea
        label="Type it, or use the microphone on your keyboard"
        value={text}
        onInput={setText}
        placeholder={placeholder}
      />
      {children}
      <AssistantProblem exchange={exchange} />
      <SubmitButton kind="primary" disabled={!canSend}>
        Send
      </SubmitButton>
      <Caption>{`You stay on this screen. ${has}`}</Caption>
    </Form>
  );
}

/** The one way to ask the assistant for something in writing, on whichever screen you are on. */
export function AssistantCard(props: AssistantCardProps) {
  const { title, exchange } = props;
  const asking = exchange.state === 'idle' || exchange.state === 'failed';
  return (
    <Card tone="accent" label={title}>
      <Label>Assistant · in this app</Label>
      <CardTitle>{title}</CardTitle>
      {asking ? <Ask {...props} /> : <p class="assistant__asked">{exchange.asked}</p>}
      <AssistantReply {...props} waiting="Thinking…" another="Ask something else" />
    </Card>
  );
}
