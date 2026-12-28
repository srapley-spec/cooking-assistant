import { useState } from 'preact/hooks';
import { Button, LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { ListAndDetail } from '../../components/list-and-detail.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MealSteps } from '../../components/meal-steps.tsx';
import { Messages } from '../../components/messages.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { RunningLate } from '../../components/running-late.tsx';
import { StepDetails } from '../../components/step-details.tsx';
import { StepRow, StepRows } from '../../components/step-row.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import { useWide } from '../../layout/use-wide.ts';
import type { PlanGroup, PlanRow, PlanView } from '../../plan/plan-view.ts';
import type { PlanPage, ReadyPlan } from '../../plan/use-plan-page.ts';
import { ROUTES, withQuery } from '../../routes.ts';

interface Opening {
  open: string | null;
  setOpen: (id: string | null) => void;
  wide: boolean;
}

function Row({ row, details, open, setOpen, wide }: PlanRow & Opening) {
  const isOpen = open === row.id;
  if (wide) return <StepRow row={row} selected={isOpen} onPress={() => setOpen(row.id)} />;
  return (
    <StepRow row={row} open={isOpen} onPress={() => setOpen(isOpen ? null : row.id)}>
      <StepDetails {...details} />
    </StepRow>
  );
}

function Group({ label, rows, ...opening }: PlanGroup & Opening) {
  return (
    <section>
      <SectionTitle>{label}</SectionTitle>
      <StepRows label={label}>
        {rows.map((one) => (
          <Row key={one.row.id} {...one} {...opening} />
        ))}
      </StepRows>
    </section>
  );
}

function Selected({ chosen }: { chosen: PlanRow | undefined }) {
  if (!chosen) return null;
  return (
    <Card label="Selected step">
      <Caption>{chosen.row.clock}</Caption>
      <SectionTitle>{chosen.row.text}</SectionTitle>
      <StepDetails {...chosen.details} />
    </Card>
  );
}

function Notes({ view }: { view: PlanView }) {
  return (
    <>
      <Messages title="Check before serving" tone="safety" lines={view.needs} />
      <Messages title="This plan does not work yet" tone="planned" lines={view.clashes} />
      <Messages title="Worth knowing" tone="plain" lines={view.warnings} />
      {view.changed && (
        <Card tone="planned">
          <p>{view.changed}</p>
        </Card>
      )}
    </>
  );
}

function Actions({ id, page }: { id: string; page: PlanPage }) {
  return (
    <>
      <RunningLate shifted={page.moved} disabled={page.saving} onShift={page.move} />
      <LinkButton kind="primary" href={withQuery(ROUTES.shop, { id })}>
        Next: the shopping list
      </LinkButton>
      <Button disabled={page.saving} onPress={page.start}>
        Skip shopping: start the cook
      </Button>
    </>
  );
}

function Ready({ ready, page }: { ready: ReadyPlan; page: PlanPage }) {
  const { view, steps, id } = ready;
  const wide = useWide();
  const [open, setOpen] = useState<string | null>(null);
  const rows = view.groups.flatMap((group) => group.rows);
  const chosen = rows.find(({ row }) => row.id === open) ?? rows[0];
  const opening = { open: wide ? (chosen?.row.id ?? null) : open, setOpen, wide };
  return (
    <Page title={view.title} label={view.label} wide>
      <MealSteps steps={steps} />
      <Notice>{page.problem}</Notice>
      {view.courses && <Caption>{view.courses}</Caption>}
      <ListAndDetail
        list={
          <>
            {!wide && <Notes view={view} />}
            {view.groups.map((group) => (
              <Group key={group.label} {...group} {...opening} />
            ))}
          </>
        }
        detail={
          <>
            {wide && <Selected chosen={chosen} />}
            {wide && <Notes view={view} />}
            <Actions id={id} page={page} />
          </>
        }
      />
    </Page>
  );
}

/** The whole meal as one timeline, worked back from when it is eaten. */
export function PlanScreen({ page }: { page: PlanPage }) {
  if (page.state.kind === 'ready') return <Ready ready={page.state.value} page={page} />;
  return (
    <Page title="The plan">
      <LoadedView state={page.state}>{() => null}</LoadedView>
    </Page>
  );
}
