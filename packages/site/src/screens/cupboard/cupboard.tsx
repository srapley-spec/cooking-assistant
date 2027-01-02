import { useState } from 'preact/hooks';
import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { Field } from '../../components/field.tsx';
import { Folded } from '../../components/folded.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { OfferRow } from '../../components/offer-row.tsx';
import { Page } from '../../components/page.tsx';
import { Rows } from '../../components/rows.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import { UndoStrip } from '../../components/undo-strip.tsx';
import type { CupboardView } from '../../cupboard/cupboard-view.ts';
import { NOTHING_TYPED } from '../../cupboard/edit-item.ts';
import { useAdding } from '../../cupboard/use-adding.ts';
import type { CupboardPage } from '../../cupboard/use-cupboard-page.ts';
import { RanOutRow, ThingRow } from './cupboard-thing.tsx';
import { ItemForm } from './item-form.tsx';

const USES =
  'The shopping list says to look here before you buy, and Ideas and new recipes cook with what is here. A change counts at once, for everybody.';

interface ReadyProps {
  view: CupboardView;
  page: CupboardPage;
}

/** Stays open after each one, for putting the shopping away. */
function AddForm({
  view: { kinds },
  page: { changes },
  close,
}: ReadyProps & { close: () => void }) {
  const add = useAdding(changes.add);
  return (
    <Card label="Add something">
      <SectionTitle>Add something</SectionTitle>
      <ItemForm
        action="Add it"
        start={NOTHING_TYPED}
        kinds={kinds}
        disabled={changes.saving}
        onSave={add}
      >
        <Button onPress={close}>Done</Button>
      </ItemForm>
    </Card>
  );
}

function Add(props: ReadyProps) {
  const [adding, setAdding] = useState(false);
  if (adding) return <AddForm {...props} close={() => setAdding(false)} />;
  return (
    <Button kind="primary" cook onPress={() => setAdding(true)}>
      Add something
    </Button>
  );
}

function Groups({ view: { groups, isFolded, kinds }, page }: ReadyProps) {
  return (
    <>
      {groups.map(({ title, rows }) => (
        <Card key={title} label={title}>
          <Folded title={title} note={String(rows.length)} open={!isFolded}>
            <Rows>
              {rows.map((row) => (
                <ThingRow key={row.thing.id} row={row} page={page} kinds={kinds} />
              ))}
            </Rows>
          </Folded>
        </Card>
      ))}
    </>
  );
}

function RanOut({ view: { ranOut }, page }: ReadyProps) {
  if (ranOut.length === 0) return null;
  return (
    <Card label="Ran out">
      <Folded title="Ran out" note={String(ranOut.length)} open>
        <Rows>
          {ranOut.map((row) => (
            <RanOutRow key={row.thing.id} row={row} page={page} />
          ))}
        </Rows>
      </Folded>
    </Card>
  );
}

function Gaps({ view: { gaps }, page }: ReadyProps) {
  if (gaps.length === 0) return null;
  const title = 'Labels nobody could read';
  return (
    <Card label={title}>
      <Folded title={title} note={String(gaps.length)}>
        <Caption>Once you know what one is, add it by its name and take it off here.</Caption>
        <Rows>
          {gaps.map(({ id, text }) => (
            <OfferRow
              key={id}
              text={text}
              action="Take off"
              label={`Take off: ${text}`}
              disabled={page.changes.saving}
              onPress={() => page.changes.takeOff(id, text)}
            />
          ))}
        </Rows>
      </Folded>
    </Card>
  );
}

/** Searching, and narrowing to what wants sorting out. */
function Find({ view: { shows, show }, page }: ReadyProps) {
  return (
    <>
      <Field
        label="Search the cupboard"
        hideLabel
        search
        placeholder="Search the cupboard"
        value={page.text}
        onInput={page.setText}
      />
      {shows.length > 0 && (
        <Choices label="Show" options={shows} selected={show} onSelect={page.setShow} />
      )}
    </>
  );
}

function Ready({ view, page }: ReadyProps) {
  const { noMatch, isEmpty } = view;
  return (
    <>
      <Caption>{view.counts}</Caption>
      <Notice>{page.problem}</Notice>
      <UndoStrip inSight undo={page.changes.undo} disabled={page.changes.saving} />
      {isEmpty ? (
        <p>Nothing is listed yet. Add what you have, a shelf at a time.</p>
      ) : (
        <Find view={view} page={page} />
      )}
      <Add view={view} page={page} />
      {noMatch && <p>{noMatch}</p>}
      <Groups view={view} page={page} />
      <RanOut view={view} page={page} />
      <Gaps view={view} page={page} />
      <Caption>{USES}</Caption>
    </>
  );
}

/** What is in the cupboard, and keeping it up to date. What is changed here is private. */
export function CupboardScreen({ page }: { page: CupboardPage }) {
  return (
    <Page title="In the cupboard">
      <LoadedView state={page.view}>{(view) => <Ready view={view} page={page} />}</LoadedView>
    </Page>
  );
}
