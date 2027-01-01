import { useState } from 'preact/hooks';
import { SubmitButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import type { Option } from '../../components/choices.tsx';
import { Field } from '../../components/field.tsx';
import { Form } from '../../components/form.tsx';
import { OpeningRow } from '../../components/opening-row.tsx';
import { Rows } from '../../components/rows.tsx';
import { Select } from '../../components/select.tsx';
import { Caption, CardTitle } from '../../components/text.tsx';
import type { CookView } from '../../cook/cook-view.ts';
import type { ProbePlacesView, ProbeRow } from '../../cook/probe-places.ts';
import type { CookPage } from '../../cook/use-cook-page.ts';
import { usePlaceForm, type NewPart } from '../../cook/use-place-form.ts';

function NewPartFields({ part, kinds }: { part: NewPart; kinds: Option[] }) {
  return (
    <>
      <Field
        label="Which part, or which piece"
        placeholder="Turkey thigh"
        value={part.label}
        onInput={part.setLabel}
      />
      <Select
        label="What kind of food is it?"
        options={kinds}
        selected={part.kind}
        onSelect={part.setKind}
      />
      <Field label="Target, °C" value={part.target} onInput={part.setTarget} numeric />
      {part.safety && <Caption>{part.safety}</Caption>}
      <Caption>The app waits for every probe in this step before it says it is ready.</Caption>
    </>
  );
}

interface FormProps {
  view: ProbePlacesView;
  row: ProbeRow;
  page: CookPage;
  onSaved: () => void;
}

/** Which food and which part of it. A part nobody has named yet needs a target as well. */
function PlaceForm({ view, row, page, onSaved }: FormProps) {
  const form = usePlaceForm(view, row);
  const save = async () => {
    if (form.put !== undefined && (await page.putProbe(row.number, form.put))) onSaved();
  };
  return (
    <Form onSubmit={() => void save()}>
      <Select
        label={`What is probe ${row.number} in?`}
        options={view.options}
        selected={form.picked}
        onSelect={form.pick}
      />
      {form.part && <NewPartFields part={form.part} kinds={view.kinds} />}
      {form.note && <Caption>{form.note}</Caption>}
      <SubmitButton cook disabled={page.saving || form.put === undefined}>
        Save
      </SubmitButton>
    </Form>
  );
}

/** Every probe of the kitchen, and what it is in. Each opens to be put somewhere else. */
export function ProbePlaces({
  view: { probePlaces: view },
  page,
}: {
  view: CookView;
  page: CookPage;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (!view || view.rows.length === 0) return null;
  return (
    <Card label="Which probe is where">
      <CardTitle>Which probe is where</CardTitle>
      <Caption>
        Tap a probe to say what it is in. For something not in the plan, add a timer for it first.
      </Caption>
      {view.unmeasured.map((label) => (
        <Caption key={label}>{`No probe is in: ${label}.`}</Caption>
      ))}
      <Rows>
        {view.rows.map((row) => (
          <OpeningRow
            key={row.number}
            title={`Probe ${row.number}`}
            detail={row.detail}
            end={row.reading}
            flags={[]}
            isOpen={open === row.number}
            onPress={() => setOpen(open === row.number ? null : row.number)}
          >
            {open === row.number && (
              <PlaceForm view={view} row={row} page={page} onSaved={() => setOpen(null)} />
            )}
          </OpeningRow>
        ))}
      </Rows>
    </Card>
  );
}
