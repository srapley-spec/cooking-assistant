import type { DraftChanged, Said } from '@cooking-assistant/core';
import { useRef } from 'preact/hooks';
import './assistant-card.css';
import { AssistantProblem } from './assistant-reply.tsx';
import { Button, SubmitButton } from './button.tsx';
import { Card } from './card.tsx';
import { Form } from './form.tsx';
import { Notice } from './notice.tsx';
import { ChangeInWords } from './proposal.tsx';
import { Asked, Earlier, NewestTurn } from './talk.tsx';
import { TextArea } from './text-area.tsx';
import { Caption, CardTitle, Label } from './text.tsx';
import type { DraftChange } from '../draft/use-draft-change.ts';

const WAITING = 'Thinking…';
const LEAVE =
  'Working it out. You can leave this page: the answer will be in this draft when you come back.';

interface ChangedProps {
  changed: DraftChanged;
  busy: boolean;
  putBack: () => void;
}

function Changed({ changed: { changes }, busy, putBack }: ChangedProps) {
  return (
    <Card tone="planned" label="What was changed">
      <Label>Last changed in this draft</Label>
      <ul class="proposals">
        {changes.map((change, index) => (
          <li key={index} class="proposal">
            <ChangeInWords
              {...change}
              before={change.before || null}
              after={change.after || null}
            />
          </li>
        ))}
      </ul>
      <Button disabled={busy} onPress={putBack}>
        Put it back as it was
      </Button>
      <Caption>That also takes back anything you have corrected since.</Caption>
    </Card>
  );
}

function Turns({ said }: { said: Said[] }) {
  return (
    <>
      {said.map(({ by, text }, index) =>
        by === 'person' ? (
          <Asked key={index}>{text}</Asked>
        ) : (
          <p key={index} class="assistant__reply">
            {text}
          </p>
        ),
      )}
    </>
  );
}

/** What the person has just sent, until it is part of what was said. */
function Waiting({ change: { conversation, resuming } }: { change: DraftChange }) {
  const { exchange } = conversation;
  if (resuming) return <p class="assistant__reply">{LEAVE}</p>;
  if (exchange.state !== 'waiting') return null;
  return (
    <>
      <Asked>{exchange.asked}</Asked>
      <p class="assistant__reply">{exchange.kept ? LEAVE : WAITING}</p>
    </>
  );
}

/** The newest exchange in full, and the ones before it folded away. */
function Conversation({ change }: { change: DraftChange }) {
  const { said } = change;
  const atFirst = useRef(said);
  const from = said.findLastIndex(({ by }) => by === 'person');
  const earlier = said.slice(0, Math.max(from, 0));
  return (
    <>
      {earlier.length > 0 && (
        <Earlier line="What was said before">
          <Turns said={earlier} />
        </Earlier>
      )}
      <NewestTurn shows={said === atFirst.current ? null : said}>
        <Turns said={said.slice(earlier.length)} />
        <Waiting change={change} />
      </NewestTurn>
    </>
  );
}

function Box({ change }: { change: DraftChange }) {
  const { text, setText, canSend, send, exchange } = change.conversation;
  return (
    <Form onSubmit={send}>
      <TextArea
        label="Type it, or use the microphone on your keyboard"
        value={text}
        onInput={setText}
        placeholder="For example: I have plain flour but no self-raising. What would you do?"
      />
      <AssistantProblem exchange={exchange} />
      <SubmitButton kind="primary" disabled={!canSend || change.busy}>
        Send
      </SubmitButton>
    </Form>
  );
}

/**
 * Talking a recipe over before it is saved, as many times as it takes. It is under the recipe and
 * above Save, so that the recipe is read, then talked about, then settled.
 */
export function TalkItOver({ change }: { change: DraftChange }) {
  const { place, busy, problem, changed, putBack } = change;
  return (
    <div ref={place} class="list-detail__detail">
      <Card tone="accent" label="Talk it over">
        <Label>Assistant · in this app</Label>
        <CardTitle>Anything to ask or change?</CardTitle>
        <Conversation change={change} />
        <Notice>{problem}</Notice>
        {!busy && <Box change={change} />}
        <Caption>
          Ask as often as you like. Changes go into this draft, and nothing is saved until you save
          the recipe.
        </Caption>
      </Card>
      {changed && <Changed changed={changed} busy={busy} putBack={putBack} />}
    </div>
  );
}
