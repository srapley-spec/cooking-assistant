import { useState } from 'preact/hooks';
import { Button } from './button.tsx';
import { TextArea } from './text-area.tsx';
import { Caption } from './text.tsx';

interface OwnNotesProps {
  notes: string;
  onInput: (notes: string) => void;
}

/**
 * A person's own changes to a recipe they are adding, for the assistant to work in. It is asked
 * for only by whoever wants it, so that adding a recipe as it stands takes no more than before.
 */
export function OwnNotes({ notes, onInput }: OwnNotesProps) {
  const [open, setOpen] = useState(false);
  if (!open && notes === '')
    return <Button onPress={() => setOpen(true)}>Add your own notes</Button>;
  return (
    <>
      <TextArea
        focus={open}
        label="Your notes: anything to change or remember"
        placeholder="We halve the sugar. Bake it in the small tin."
        value={notes}
        onInput={onInput}
      />
      <Caption>They are worked into the recipe, and the draft marks what they changed.</Caption>
    </>
  );
}
