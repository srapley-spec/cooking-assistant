import type { DraftChanged } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { AssistantCard } from './assistant-card.tsx';
import { Button } from './button.tsx';
import { Card } from './card.tsx';
import { Notice } from './notice.tsx';
import { ChangeInWords } from './proposal.tsx';
import { Caption, Label } from './text.tsx';
import type { DraftChange } from '../draft/use-draft-change.ts';

const LEAVE =
  'Working it out. You can leave this page: the change will be in this draft when you come back.';

interface ChangedProps {
  changed: DraftChanged;
  busy: boolean;
  putBack: () => void;
}

function Changed({ changed: { asked, changes }, busy, putBack }: ChangedProps) {
  return (
    <Card tone="planned" label="What was changed">
      <Label>Changed in this draft</Label>
      <p>{`You asked: ${asked}`}</p>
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

/**
 * Saying what to change in a draft, such as an ingredient nobody has. It is a button until it is
 * wanted, so that a recipe that is right is read and saved with nothing in the way.
 */
export function AskForChange({ change }: { change: DraftChange }) {
  const { conversation, place, resuming, busy, problem, changed, putBack } = change;
  const [open, setOpen] = useState(false);
  const isAsking = open || conversation.exchange.state !== 'idle';
  return (
    <div ref={place} class="list-detail__detail">
      <Notice>{resuming ? LEAVE : problem}</Notice>
      {!resuming && !isAsking && (
        <Button onPress={() => setOpen(true)}>Swap or change something</Button>
      )}
      {!resuming && isAsking && (
        <AssistantCard
          {...conversation}
          title="What would you like to change?"
          placeholder="For example: I have plain flour but no self-raising."
          has="It changes the ingredients and the method in this draft. Nothing is saved until you save the recipe."
          kept={LEAVE}
        />
      )}
      {changed && <Changed changed={changed} busy={busy} putBack={putBack} />}
    </div>
  );
}
