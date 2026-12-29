import type { ComponentChildren } from 'preact';
import './assistant-card.css';
import { Button, SubmitButton } from './button.tsx';
import { Card } from './card.tsx';
import { Form } from './form.tsx';
import { Caption, CardTitle, Label } from './text.tsx';
import { TextArea } from './text-area.tsx';

/** Where one request to the assistant has got to. */
export type Exchange =
  | { state: 'idle' }
  | { state: 'waiting'; asked: string }
  /** `example` is a fixed reply, sent while no model is connected. It must never look real. */
  | { state: 'answered'; asked: string; reply: string; example: boolean }
  /** The words are still in the box, so they can be sent again. */
  | { state: 'failed'; problem: string };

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
      {exchange.state === 'failed' && <p class="assistant__problem">{exchange.problem}</p>}
      <SubmitButton kind="primary" disabled={!canSend}>
        Send
      </SubmitButton>
      <Caption>{`You stay on this screen. ${has}`}</Caption>
    </Form>
  );
}

function Reply({ exchange, again, next }: Pick<AssistantCardProps, 'exchange' | 'again' | 'next'>) {
  if (exchange.state === 'waiting') return <p class="assistant__reply">Thinking…</p>;
  if (exchange.state !== 'answered') return null;
  return (
    <>
      <p class="assistant__reply">{exchange.reply}</p>
      {exchange.example && (
        <Caption>This is an example reply. No assistant is connected to the app yet.</Caption>
      )}
      <div class="assistant__next">
        {next}
        <Button onPress={again}>Ask something else</Button>
      </div>
    </>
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
      {/* Always present, so a screen reader hears the reply arrive. */}
      <div class="assistant__answer" role="status">
        <Reply {...props} />
      </div>
    </Card>
  );
}
