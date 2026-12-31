import { useState } from 'preact/hooks';
import { SubmitButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { ManyChoices } from '../../components/choices.tsx';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { Field } from '../../components/field.tsx';
import { Form } from '../../components/form.tsx';
import { Stepper } from '../../components/stepper.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import limits from '../../config/equipment-limits.json';
import {
  describeEquipment,
  removeEquipment,
  setAlsoFor,
  setCapacity,
} from '../../kitchen/edit-kitchen.ts';
import type { EquipmentView } from '../../kitchen/kitchen-view.ts';
import type { KitchenPageState } from '../../kitchen/use-kitchen-page.ts';
import { WhatItHasDone } from './measured.tsx';

interface DetailsProps {
  open: EquipmentView;
  page: KitchenPageState;
}

function Words({ open, page }: DetailsProps) {
  const [words, setWords] = useState(open.words);
  const save = () => void page.save((kitchen) => describeEquipment(kitchen, open.id, words));
  return (
    <Card label="Details">
      <Form onSubmit={save}>
        <Field
          label="Name"
          value={words.label}
          onInput={(label) => setWords({ ...words, label })}
        />
        <Field
          label="Make and model"
          value={words.model}
          onInput={(model) => setWords({ ...words, model })}
        />
        <Field
          label="Settings it has, separated by commas"
          value={words.modes}
          onInput={(modes) => setWords({ ...words, modes })}
        />
        <TextArea
          label="How it behaves"
          placeholder="Such as: cooks meat faster than recipes say"
          value={words.notes}
          onInput={(notes) => setWords({ ...words, notes })}
        />
        <SubmitButton kind="primary" disabled={page.saving}>
          Save the details
        </SubmitButton>
      </Form>
    </Card>
  );
}

function InAPlan({ open, page }: DetailsProps) {
  return (
    <Card label="In a plan">
      <Stepper
        label="How many things it can do at once"
        unit="thing"
        value={open.capacity}
        min={1}
        max={limits.mostAtOnce}
        onChange={(capacity) =>
          void page.save((kitchen) => setCapacity(kitchen, open.id, capacity))
        }
      />
      <Caption>Such as how many shelves or rings it has. A plan warns when it needs more.</Caption>
      {open.standsFor.length > 0 && (
        <ManyChoices
          label="Also use it when a recipe asks for"
          options={open.standsFor}
          selected={open.alsoFor}
          onToggle={(name, on) =>
            void page.save((kitchen) => setAlsoFor(kitchen, open.id, name, on))
          }
        />
      )}
    </Card>
  );
}

/** One piece of equipment. The buttons save as they are tapped; the boxes save together. */
export function EquipmentDetails({ open, page }: DetailsProps) {
  return (
    <>
      <SectionTitle>{open.words.label}</SectionTitle>
      <WhatItHasDone open={open} />
      <InAPlan open={open} page={page} />
      <Words key={page.reading} open={open} page={page} />
      <Card label="Remove">
        <ConfirmButton
          sure={`Yes, remove ${open.words.label}`}
          disabled={page.saving}
          onConfirm={() => void page.save((kitchen) => removeEquipment(kitchen, open.id))}
        >
          {`Remove ${open.words.label}`}
        </ConfirmButton>
      </Card>
    </>
  );
}
