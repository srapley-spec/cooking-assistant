import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { ButtonRow } from '../../components/button-row.tsx';
import { SubmitButton } from '../../components/button.tsx';
import type { Option } from '../../components/choices.tsx';
import { Field } from '../../components/field.tsx';
import { Folded } from '../../components/folded.tsx';
import { Form } from '../../components/form.tsx';
import { Notice } from '../../components/notice.tsx';
import { Select } from '../../components/select.tsx';
import { wordsProblem, type ItemWords } from '../../cupboard/edit-item.ts';

interface ItemFormProps {
  start: ItemWords;
  kinds: Option[];
  action: string;
  disabled: boolean;
  /** Answers whether it was saved. What was typed is kept if it was not. */
  onSave: (typed: ItemWords) => Promise<boolean>;
  /** Once it is saved. Without it, the boxes are emptied for the next thing. */
  onSaved?: () => void;
  /** Everything is in sight, for putting something right. */
  isWhole?: boolean;
  /** The buttons beside the one that saves. */
  children: ComponentChildren;
}

/** One thing in the cupboard. Only its name is needed. */
export function ItemForm(props: ItemFormProps) {
  const { start, kinds, action, disabled, onSave, onSaved, isWhole, children } = props;
  const [typed, setTyped] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    const wrong = wordsProblem(typed);
    setProblem(wrong);
    if (wrong !== null || !(await onSave(typed))) return;
    if (onSaved) onSaved();
    else setTyped(start);
  };
  const box = (key: keyof ItemWords) => ({
    value: typed[key],
    onInput: (text: string) => setTyped((now) => ({ ...now, [key]: text })),
  });
  return (
    <Form onSubmit={() => void save()}>
      <Field label="What it is" {...box('name')} focus />
      <Select
        label="Listed under"
        options={kinds}
        selected={typed.kind}
        onSelect={box('kind').onInput}
      />
      <Field label="How many, if you counted" numeric {...box('count')} />
      <Folded title="More about it" open={isWhole}>
        <Field label="Make" {...box('brand')} />
        <Field label="Size on the label, such as 400g" {...box('pack')} />
        <Field label="Date on the lid, such as 2027, 08/2027 or 15/08/2027" {...box('dateOnLid')} />
        <Field label="Other names recipes use for it, with commas between" {...box('alsoCalled')} />
        <Field label="Note" {...box('note')} />
      </Folded>
      <Notice>{problem}</Notice>
      <ButtonRow>
        <SubmitButton kind="primary" disabled={disabled}>
          {action}
        </SubmitButton>
        {children}
      </ButtonRow>
    </Form>
  );
}
