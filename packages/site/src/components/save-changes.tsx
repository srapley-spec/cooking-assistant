import { useState } from 'preact/hooks';
import { Button, SubmitButton } from './button.tsx';
import { Field } from './field.tsx';
import { Form } from './form.tsx';
import { Label } from './text.tsx';

/** The two places changes to a recipe can go. */
export interface SaveChanges {
  toThis: () => void;
  asNew: (name: string) => void;
}

function NewName({ disabled, onSave }: { disabled: boolean; onSave: (name: string) => void }) {
  const [name, setName] = useState('');
  const called = name.trim();
  return (
    <Form onSubmit={() => called !== '' && !disabled && onSave(called)}>
      <Field
        label="Name of the new recipe"
        value={name}
        onInput={setName}
        autocomplete="off"
        focus
      />
      <SubmitButton kind="primary" disabled={disabled || called === ''}>
        Save the new recipe
      </SubmitButton>
    </Form>
  );
}

/** Neither place is the usual one, so both buttons look the same. */
export function SaveChangesCard({ to, disabled }: { to: SaveChanges; disabled: boolean }) {
  const [isNaming, setNaming] = useState(false);
  return (
    <section class="proposal__save" aria-label="Save">
      <Label>Where should this go?</Label>
      <div class="proposal__decide">
        <Button disabled={disabled} onPress={to.toThis}>
          Change this recipe
        </Button>
        <Button disabled={disabled} expanded={isNaming} onPress={() => setNaming(!isNaming)}>
          Save as a new recipe
        </Button>
      </div>
      <p>
        A new recipe leaves this one as it is, and any other dish too. Nothing is saved until you
        choose.
      </p>
      {isNaming && <NewName disabled={disabled} onSave={to.asNew} />}
    </section>
  );
}
