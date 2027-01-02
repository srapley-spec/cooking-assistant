import { useState } from 'preact/hooks';
import { ButtonRow } from '../../components/button-row.tsx';
import { Button } from '../../components/button.tsx';
import type { Option } from '../../components/choices.tsx';
import { OpeningRow } from '../../components/opening-row.tsx';
import type { CupboardRowView } from '../../cupboard/cupboard-view.ts';
import { wordsFor } from '../../cupboard/edit-item.ts';
import type { CupboardPage } from '../../cupboard/use-cupboard-page.ts';
import { ItemForm } from './item-form.tsx';

interface RowProps {
  row: CupboardRowView;
  page: CupboardPage;
}

const rowFor = ({ row, page }: RowProps) => ({
  ...{ title: row.thing.name, detail: row.detail, end: row.end, flags: row.flags },
  isOpen: page.openId === row.thing.id,
  onPress: () => page.open(row.thing.id),
});

const TakeOff = ({ row: { thing }, page: { changes } }: RowProps) => (
  <Button disabled={changes.saving} onPress={() => changes.takeOff(thing.id, thing.name)}>
    Take it off the list
  </Button>
);

/** For something somebody counted: one less, or one more. */
function Counted({ row: { thing, oneFewer, oneMore }, page: { changes } }: RowProps) {
  const { saving, setCount } = changes;
  if (oneMore === null) return null;
  return (
    <ButtonRow>
      {oneFewer !== null && (
        <Button cook disabled={saving} onPress={() => setCount(thing, oneFewer)}>
          Used one
        </Button>
      )}
      <Button cook disabled={saving} onPress={() => setCount(thing, oneMore)}>
        Got another
      </Button>
    </ButtonRow>
  );
}

function Settle({ row: { thing }, page: { changes } }: RowProps) {
  if (thing.unconfirmed === undefined) return null;
  return (
    <Button cook disabled={changes.saving} onPress={() => changes.settle(thing)}>
      It is right as it is
    </Button>
  );
}

type WithKinds = RowProps & { kinds: Option[] };

function Edit({ kinds, close, ...props }: WithKinds & { close: () => void }) {
  const { thing } = props.row;
  const { saving, edit } = props.page.changes;
  return (
    <>
      <ItemForm
        isWhole
        action="Save"
        start={wordsFor(thing)}
        kinds={kinds}
        disabled={saving}
        onSave={(typed) => edit(thing, typed)}
        onSaved={close}
      >
        <Button onPress={close}>Cancel</Button>
      </ItemForm>
      <TakeOff {...props} />
    </>
  );
}

/** Everything to do with one thing. Each can be undone, so none asks twice. */
function Actions({ kinds, ...props }: WithKinds) {
  const [editing, setEditing] = useState(false);
  const { changes } = props.page;
  if (editing) return <Edit {...props} kinds={kinds} close={() => setEditing(false)} />;
  return (
    <>
      <ButtonRow>
        <Button cook disabled={changes.saving} onPress={() => changes.ranOut(props.row.thing)}>
          Ran out
        </Button>
        <Button cook onPress={() => setEditing(true)}>
          Change
        </Button>
      </ButtonRow>
      <Counted {...props} />
      <Settle {...props} />
    </>
  );
}

export function ThingRow({ kinds, ...props }: WithKinds) {
  const row = rowFor(props);
  return <OpeningRow {...row}>{row.isOpen && <Actions {...props} kinds={kinds} />}</OpeningRow>;
}

/** Something that ran out, until it is bought again. */
export function RanOutRow(props: RowProps) {
  const { page } = props;
  const { thing } = props.row;
  const row = rowFor(props);
  return (
    <OpeningRow {...row}>
      {row.isOpen && (
        <ButtonRow>
          <Button cook disabled={page.changes.saving} onPress={() => page.changes.bought(thing)}>
            Bought again
          </Button>
          <TakeOff {...props} />
        </ButtonRow>
      )}
    </OpeningRow>
  );
}
