import { Caption } from '../../components/text.tsx';
import { Field } from '../../components/field.tsx';
import { Select } from '../../components/select.tsx';
import { KIND_OPTIONS, type ThingWords } from '../../freezer/edit-thing.ts';

interface ThingFieldsProps {
  typed: ThingWords;
  onType: (typed: ThingWords) => void;
}

/** What it is, how much, and what kind of food. */
export function WhatFields({ typed, onType }: ThingFieldsProps) {
  return (
    <>
      <Field label="What it is" value={typed.name} onInput={(name) => onType({ ...typed, name })} />
      <Field
        label="How much, such as 500 g or 2 tubs"
        value={typed.amount}
        onInput={(amount) => onType({ ...typed, amount })}
      />
      <Select
        label="Kind of food, which decides how long it stays good"
        options={KIND_OPTIONS}
        selected={typed.kind}
        onSelect={(kind) => onType({ ...typed, kind })}
      />
    </>
  );
}

interface DateFieldsProps extends ThingFieldsProps {
  /** What is known already, such as "Frozen in October". */
  known: string;
}

export function DateFields({ typed, onType, known }: DateFieldsProps) {
  return (
    <>
      <Field
        pick="date"
        label="Day it was frozen"
        value={typed.frozen}
        onInput={(frozen) => onType({ ...typed, frozen })}
      />
      <Caption>{`Now: ${known}. A best guess is fine.`}</Caption>
      <Field
        pick="date"
        label="Best before date, if there is a packet"
        value={typed.bestBefore}
        onInput={(bestBefore) => onType({ ...typed, bestBefore })}
      />
    </>
  );
}
