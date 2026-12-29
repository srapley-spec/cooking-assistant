import { useState } from 'preact/hooks';
import { AssistantProblem } from '../../components/assistant-reply.tsx';
import { ButtonRow } from '../../components/button-row.tsx';
import { Button, SubmitButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { CountedTitle } from '../../components/counted-title.tsx';
import { Form } from '../../components/form.tsx';
import { Notice } from '../../components/notice.tsx';
import { OpeningRow } from '../../components/opening-row.tsx';
import { Rows } from '../../components/rows.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { Caption } from '../../components/text.tsx';
import { NOTHING_TYPED, wordsFor, wordsProblem } from '../../freezer/edit-thing.ts';
import {
  corrected,
  settled,
  things,
  toCheckRow,
  WHEN_OPTIONS,
  type CheckLine,
} from '../../freezer/inventory.ts';
import type { InventoryPage } from '../../freezer/use-inventory-page.ts';
import { EditForm } from './edit-form.tsx';
import { WhatFields } from './thing-fields.tsx';

interface PageProps {
  page: InventoryPage;
}

function Line({ line, page }: PageProps & { line: CheckLine }) {
  const [editing, setEditing] = useState(false);
  const row = toCheckRow(line, page.when, page.today);
  const isAsking = row.isUnsure && !editing;
  const { saving } = page;
  return (
    <OpeningRow
      title={row.name}
      detail={row.detail}
      end={row.amount}
      flags={row.flags}
      isOpen={editing}
      onPress={() => setEditing(!editing)}
    >
      {isAsking && (
        <ButtonRow>
          <Button cook disabled={saving} onPress={() => page.change(settled(line))}>
            That is right
          </Button>
          <Button cook onPress={() => setEditing(true)}>
            Change it
          </Button>
        </ButtonRow>
      )}
      {editing && (
        <EditForm
          start={wordsFor(line.read)}
          known={row.detail}
          today={page.today}
          disabled={saving}
          onSave={(typed) => {
            page.change(corrected(line, typed));
            setEditing(false);
          }}
        >
          <Button
            label={`Remove ${row.name}`}
            disabled={saving}
            onPress={() => page.remove(line.id)}
          >
            Remove
          </Button>
        </EditForm>
      )}
    </OpeningRow>
  );
}

function AddByHand({ page }: PageProps) {
  const [typed, setTyped] = useState(NOTHING_TYPED);
  const [problem, setProblem] = useState<string | null>(null);
  const add = () => {
    const wrong = wordsProblem(typed, page.today);
    setProblem(wrong);
    if (wrong !== null) return;
    page.add(typed);
    setTyped(NOTHING_TYPED);
  };
  return (
    <Form onSubmit={add}>
      <WhatFields typed={typed} onType={setTyped} />
      <Notice>{problem}</Notice>
      <SubmitButton cook disabled={page.saving}>
        Add to the list
      </SubmitButton>
    </Form>
  );
}

function AddByVoice({ page: { conversation, busy, saving } }: PageProps) {
  return (
    <Form onSubmit={conversation.send}>
      <TextArea
        rows={2}
        label="Missed something? Say or type it"
        placeholder="half a loaf, 4 fish fingers"
        value={conversation.text}
        onInput={conversation.setText}
      />
      <AssistantProblem exchange={conversation.exchange} />
      <SubmitButton cook disabled={saving || busy !== null || !conversation.canSend}>
        {busy ? 'Reading it…' : 'Add to the list'}
      </SubmitButton>
    </Form>
  );
}

function Save({ page }: PageProps) {
  const { lines, isExample, place, save } = page;
  const cannot = page.saving || page.busy !== null || lines.length === 0;
  if (isExample) {
    return (
      <Notice>
        This is an example reply, so it cannot be saved. No assistant is connected to the app yet.
        You can still add things one at a time.
      </Notice>
    );
  }
  return (
    <>
      <Button kind="primary" cook disabled={cannot} onPress={save}>
        {`Save ${things(lines.length)} to ${place}`}
      </Button>
      <Caption>
        Nothing is saved until you press this. Anything still marked not sure is saved with that
        mark, so you can settle it later.
      </Caption>
    </>
  );
}

/** What was read or typed, to put right before it is saved. */
export function CheckList({ page }: PageProps) {
  const { lines, place, byHand, when, setWhen } = page;
  return (
    <>
      <Card label="The list">
        <CountedTitle title={`${place} · ${lines.length}`} hint="Tap a line to change it" />
        {lines.length === 0 && <p>Nothing on the list yet. Add the first thing below.</p>}
        <Rows>
          {lines.map((line) => (
            <Line key={line.id} line={line} page={page} />
          ))}
        </Rows>
        {byHand ? <AddByHand page={page} /> : <AddByVoice page={page} />}
      </Card>
      <Choices
        label="Roughly when was this lot frozen?"
        options={WHEN_OPTIONS}
        selected={when}
        onSelect={setWhen}
      />
      <Caption>
        One answer for everything here with no date of its own. A guess is enough. If you leave it,
        the list is saved as date not known.
      </Caption>
      <Notice>{page.problem}</Notice>
      <Save page={page} />
      <Button cook disabled={page.saving} onPress={page.toWays}>
        Back: start this place again
      </Button>
    </>
  );
}
