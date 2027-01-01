import { useState } from 'preact/hooks';
import { Button, LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { CookNext } from '../../components/cook-next.tsx';
import { HowMuch } from '../../components/how-much.tsx';
import { ListAndDetail } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MarkButtons } from '../../components/mark-buttons.tsx';
import { Messages } from '../../components/messages.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { RunningLate } from '../../components/running-late.tsx';
import { StepDetails } from '../../components/step-details.tsx';
import { StepRow } from '../../components/step-row.tsx';
import { Caption, CardTitle } from '../../components/text.tsx';
import { useDetailFits } from '../../components/use-detail-fits.ts';
import { cookedAs } from '../../meal/meal-steps.ts';
import type { PlanRow } from '../../plan/plan-rows.ts';
import type { PlanView } from '../../plan/plan-view.ts';
import type { PlanBlock } from '../../plan/prep-view.ts';
import type { PlanPage, ReadyPlan } from '../../plan/use-plan-page.ts';
import { ROUTES, withQuery } from '../../routes.ts';
import { First, Groups, StepsInPlace } from './plan-steps.tsx';

interface PlanProps {
  ready: ReadyPlan;
  page: PlanPage;
}

const isUnsized = ({ howMuch }: PlanPage): boolean => howMuch?.isOpen ?? false;

/** What is being cooked has its amounts already. */
const Amount = ({ page }: { page: PlanPage }) =>
  isCooked(page) ? null : <HowMuch page={page.howMuch} saving={page.saving} />;

function Timers({ block, page }: { block: PlanBlock; page: PlanPage }) {
  if (!block.timers) return null;
  if (block.timers.kind === 'running') {
    return <LinkButton href={ROUTES.cook}>Timers are running: open the cook</LinkButton>;
  }
  return (
    <Button disabled={page.saving || isUnsized(page)} onPress={() => page.startPrep(block.id)}>
      {`Start with timers: ${block.timers.dish}`}
    </Button>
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

/** For the whole meal at once. Once it is being cooked, the cook has its own steps. */
function GetAhead({ ready, page }: PlanProps) {
  const { ahead } = ready.view;
  if (!ahead || isCooked(page)) return null;
  return (
    <Card>
      <CardTitle>Get the prep done early?</CardTitle>
      <Caption>
        Moves chopping, mixing and anything else that keeps. The rest stays as it is.
      </Caption>
      <Choices
        hideLabel
        label="When to do the prep"
        options={ahead.options}
        selected={ahead.selected}
        onSelect={page.getAhead}
        disabled={page.saving}
      />
    </Card>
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

/** The cook then has its own times, its own warnings and its own buttons for running late. */
const isCooked = ({ meal }: PlanPage): boolean => cookedAs(meal) !== undefined;

function Actions({ ready, page }: PlanProps) {
  return (
    <>
      {isCooked(page) || (
        <RunningLate shifted={page.moved} disabled={page.saving} onShift={page.move} />
      )}
      <LinkButton kind="primary" href={withQuery(ROUTES.shop, { id: ready.id })}>
        Next: the shopping list
      </LinkButton>
      <CookNext
        meal={page.meal}
        start="Skip shopping: start the cook"
        disabled={page.saving}
        isUnsized={isUnsized(page)}
        onStart={page.start}
      />
    </>
  );
}

/** A phone: each step opens where it is. */
function OneColumn({ ready, page }: PlanProps) {
  return (
    <>
      <Amount page={page} />
      <Notes view={ready.view} />
      <GetAhead ready={ready} page={page} />
      <StepsInPlace
        view={ready.view}
        above={(block) => <Timers block={block} page={page} />}
        below={(step) => earlyMark(step, page)}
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
          view={ready.view}
          above={(block) => <Timers block={block} page={page} />}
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
          <Amount page={page} />
          <Notes view={ready.view} />
          <GetAhead ready={ready} page={page} />
          <Actions ready={ready} page={page} />
        </>
      }
    />
  );
}

function Ready({ ready, page }: PlanProps) {
  const Layout = useDetailFits() ? TwoColumns : OneColumn;
  return (
    <Page title={ready.view.title} label={ready.view.label} wide meal={page.meal}>
      <Notice>{page.problem}</Notice>
      {ready.view.courses && <Caption>{ready.view.courses}</Caption>}
      <First view={ready.view} works={isCooked(page)} />
      <Layout ready={ready} page={page} />
    </Page>
  );
}

/** The whole meal as one timeline, worked back from when it is eaten. */
export function PlanScreen({ page }: { page: PlanPage }) {
  if (page.state.kind === 'ready') return <Ready ready={page.state.value} page={page} />;
  return (
    <Page title="The plan" meal={page.meal}>
      <LoadedView state={page.state}>{() => null}</LoadedView>
    </Page>
  );
}
