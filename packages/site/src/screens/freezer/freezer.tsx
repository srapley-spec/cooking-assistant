import { LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { CountedTitle } from '../../components/counted-title.tsx';
import { Field } from '../../components/field.tsx';
import { ListAndDetail } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { OpeningRow } from '../../components/opening-row.tsx';
import { Page } from '../../components/page.tsx';
import { Rows } from '../../components/rows.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import { UndoStrip } from '../../components/undo-strip.tsx';
import type { FreezerView, FrozenRow } from '../../freezer/freezer-view.ts';
import type { FreezerPage } from '../../freezer/use-freezer-page.ts';
import { ROUTES } from '../../routes.ts';
import { Beside, InPlace } from './frozen-details.tsx';

const ORDERS = [
  { id: 'use-first', label: 'Use first' },
  { id: 'by-place', label: 'By place' },
] as const;

const GUIDE =
  'Best by is a guide to how good the food will be, worked out from the kind of food and when it was frozen. Where that is not known, the app says so and does not guess.';

interface ReadyProps {
  view: FreezerView;
  page: FreezerPage;
}

const AddToFreezer = ({ children }: { children: string }) => (
  <LinkButton kind="primary" cook href={ROUTES.addToFreezer}>
    {children}
  </LinkButton>
);

function Empty() {
  return (
    <Card>
      <SectionTitle>Nothing is listed yet</SectionTitle>
      <p>
        Do one drawer at a time, standing at the freezer. Say what you can see, take a photo, or add
        things one by one. Each drawer is saved as you finish it, so you can stop and carry on
        another day.
      </p>
      <AddToFreezer>List the first drawer</AddToFreezer>
    </Card>
  );
}

function Row({ row, view, page }: ReadyProps & { row: FrozenRow }) {
  const open = view.open?.id === row.id && view.open;
  return (
    <OpeningRow
      title={row.name}
      detail={row.detail}
      end={row.amount}
      flags={row.flags}
      isOpen={Boolean(open)}
      beside={page.fits}
      onPress={() => page.open(row.id)}
    >
      {open && <InPlace open={open} page={page} />}
    </OpeningRow>
  );
}

function List({ view, page }: ReadyProps) {
  return (
    <>
      <Field
        label="Search the freezer"
        hideLabel
        search
        placeholder="Search the freezer"
        value={page.text}
        onInput={page.setText}
      />
      <Choices label="Show" options={ORDERS} selected={page.order} onSelect={page.setOrder} />
      {view.noMatch && <p>{view.noMatch}</p>}
      {view.groups.map(({ title, hint, rows }) => (
        <Card key={title} label={title}>
          <CountedTitle title={title} hint={hint} />
          <Rows>
            {rows.map((row) => (
              <Row key={row.id} row={row} view={view} page={page} />
            ))}
          </Rows>
        </Card>
      ))}
      <AddToFreezer>Add to the freezer</AddToFreezer>
      <Caption>{GUIDE}</Caption>
    </>
  );
}

function Ready({ view, page }: ReadyProps) {
  const detail = page.fits && view.open && (
    <Beside key={view.open.id} open={view.open} page={page} />
  );
  return (
    <>
      <Caption>{view.counts}</Caption>
      <Notice>{page.problem}</Notice>
      <UndoStrip undo={page.undo} disabled={page.saving} />
      {view.isEmpty ? (
        <Empty />
      ) : (
        <ListAndDetail list={<List {...{ view, page }} />} detail={detail} />
      )}
    </>
  );
}

/** What is frozen, where it is and what to use first. Private to the household. */
export function FreezerScreen({ page }: { page: FreezerPage }) {
  return (
    <Page title="In the freezer" wide={page.fits}>
      <LoadedView state={page.view}>{(view) => <Ready view={view} page={page} />}</LoadedView>
    </Page>
  );
}
