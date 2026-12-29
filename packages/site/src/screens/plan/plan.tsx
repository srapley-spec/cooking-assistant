import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { Button, LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { ListAndDetail } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MealSteps } from '../../components/meal-steps.tsx';
import { MarkButtons } from '../../components/mark-buttons.tsx';
import { Messages } from '../../components/messages.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { RunningLate } from '../../components/running-late.tsx';
import { StepDetails } from '../../components/step-details.tsx';
import { StepRow, StepRows } from '../../components/step-row.tsx';
import { Caption, CardTitle, SectionTitle } from '../../components/text.tsx';
import { useDetailFits } from '../../components/use-detail-fits.ts';
import type { PlanRow } from '../../plan/plan-rows.ts';
import type { PlanView } from '../../plan/plan-view.ts';
import type { PlanBlock } from '../../plan/prep-view.ts';
import type { PlanPage, ReadyPlan } from '../../plan/use-plan-page.ts';
import { ROUTES, withQuery } from '../../routes.ts';
import './plan.css';

interface PlanProps {
  ready: ReadyPlan;
  page: PlanPage;
}

interface GroupsProps extends PlanProps {
  draw: (row: PlanRow) => preact.JSX.Element;
}

function Timers({ block, page }: { block: PlanBlock; page: PlanPage }) {
  if (!block.timers) return null;
  if (block.timers.kind === 'running') {
    return <LinkButton href={ROUTES.cook}>Timers are running: open the cook</LinkButton>;
  }
  return (
    <Button disabled={page.saving} onPress={() => page.startPrep(block.id)}>
      {`Start with timers: ${block.timers.dish}`}
    </Button>
  );
}

function Groups({ ready, page, draw }: GroupsProps) {
  return (
    <>
      {ready.view.groups.map(({ label, blocks }) => (
        <section key={label} class="plan__group">
          <SectionTitle>{label}</SectionTitle>
          {blocks.map((block) => (
            <Fragment key={block.id}>
              <Timers block={block} page={page} />
              <StepRows label={label}>{block.rows.map(draw)}</StepRows>
            </Fragment>
          ))}
        </section>
      ))}
    </>
  );
}

/** What could hurt someone, and what will not work. Before everything else on every screen. */
function First({ view }: { view: PlanView }) {
  return (
    <>
      <Messages title="Check before serving" tone="safety" lines={view.needs} />
      <Messages title="This plan does not work yet" tone="planned" lines={view.clashes} />
    </>
  );
}

function Notes({ view }: { view: PlanView }) {
  return (
    <>
      <Messages title="Worth knowing" tone="plain" lines={view.warnings} />
      {view.changed && <Messages title="Adjusted" tone="planned" lines={[view.changed]} />}
    </>
  );
}

/** Only the steps before the day are marked here. The cook marks the rest. */
const earlyMark = ({ row, marked }: PlanRow, page: PlanPage) =>
  marked && (
    <MarkButtons
      finished={marked.finished}
      disabled={page.saving}
      onMark={(mark) => page.mark(row.id, mark)}
    />
  );

function Actions({ ready, page }: PlanProps) {
  return (
    <>
      <RunningLate shifted={page.moved} disabled={page.saving} onShift={page.move} />
      <LinkButton kind="primary" href={withQuery(ROUTES.shop, { id: ready.id })}>
        Next: the shopping list
      </LinkButton>
      <Button disabled={page.saving} onPress={page.start}>
        Skip shopping: start the cook
      </Button>
    </>
  );
}

/** A phone: each step opens where it is. */
function OneColumn({ ready, page }: PlanProps) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <Notes view={ready.view} />
      <Groups
        ready={ready}
        page={page}
        draw={(step) => (
          <StepRow
            key={step.row.id}
            row={step.row}
            open={open === step.row.id}
            onPress={() => setOpen(open === step.row.id ? null : step.row.id)}
          >
            <StepDetails {...step.details}>{earlyMark(step, page)}</StepDetails>
          </StepRow>
        )}
      />
      <Actions ready={ready} page={page} />
    </>
  );
}

function SelectedStep({ step, page }: { step: PlanRow; page: PlanPage }) {
  const { row, details } = step;
  return (
    <Card label="Selected step">
      <Caption>{row.clock}</Caption>
      <CardTitle>{row.text}</CardTitle>
      <StepDetails {...details}>{earlyMark(step, page)}</StepDetails>
    </Card>
  );
}

/** An iPad: the whole meal on the left, the selected step beside it. */
function TwoColumns({ ready, page }: PlanProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const rows = ready.view.groups.flatMap(({ blocks }) => blocks.flatMap((block) => block.rows));
  const selected = rows.find(({ row }) => row.id === picked) ?? rows[0];
  return (
    <ListAndDetail
      even
      list={
        <Groups
          ready={ready}
          page={page}
          draw={({ row }) => (
            <StepRow
              key={row.id}
              row={row}
              selected={row.id === selected?.row.id}
              onPress={() => setPicked(row.id)}
            />
          )}
        />
      }
      detail={
        <>
          {selected && <SelectedStep step={selected} page={page} />}
          <Notes view={ready.view} />
          <Actions ready={ready} page={page} />
        </>
      }
    />
  );
}

function Ready({ ready, page }: PlanProps) {
  const Layout = useDetailFits() ? TwoColumns : OneColumn;
  return (
    <Page title={ready.view.title} label={ready.view.label} wide>
      <MealSteps steps={ready.steps} />
      <Notice>{page.problem}</Notice>
      {ready.view.courses && <Caption>{ready.view.courses}</Caption>}
      <First view={ready.view} />
      <Layout ready={ready} page={page} />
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
