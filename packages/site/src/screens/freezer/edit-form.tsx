import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { ButtonRow } from '../../components/button-row.tsx';
import { SubmitButton } from '../../components/button.tsx';
import { Form } from '../../components/form.tsx';
import { Notice } from '../../components/notice.tsx';
import { wordsProblem, type ThingWords } from '../../freezer/edit-thing.ts';
import { DateFields, WhatFields } from './thing-fields.tsx';

interface EditFormProps {
  start: ThingWords;
  known: string;
  today: string;
  disabled?: boolean;
  onSave: (typed: ThingWords) => void;
  /** The buttons beside Save. */
  children: ComponentChildren;
}

/** Everything about one thing, to put right. */
export function EditForm({ start, known, today, disabled, onSave, children }: EditFormProps) {
  const [typed, setTyped] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const save = () => {
    const wrong = wordsProblem(typed, today);
    setProblem(wrong);
    if (wrong === null) onSave(typed);
  };
  return (
    <Form onSubmit={save}>
      <WhatFields typed={typed} onType={setTyped} />
      <DateFields typed={typed} onType={setTyped} known={known} />
      <Notice>{problem}</Notice>
      <ButtonRow>
        <SubmitButton kind="primary" disabled={Boolean(disabled)}>
          Save
        </SubmitButton>
        {children}
      </ButtonRow>
    </Form>
  );
}
