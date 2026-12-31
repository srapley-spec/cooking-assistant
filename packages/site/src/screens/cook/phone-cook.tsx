import { Button } from '../../components/button.tsx';
import { Page } from '../../components/page.tsx';
import { StepDetails } from '../../components/step-details.tsx';
import { StepRow } from '../../components/step-row.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import { TimerRow, TimerRows } from '../../components/timer-row.tsx';
import type { CookView } from '../../cook/cook-view.ts';
import type { FinishedInPlace, TimerView } from '../../cook/timer-view.ts';
import type { CookPage } from '../../cook/use-cook-page.ts';
import { count } from '../../format/words.ts';
import { Controls } from './controls.tsx';
import { FinishedSwitch } from './finished-switch.tsx';
import { LiveData } from './live-data.tsx';
import { Messages } from './messages.tsx';
import { StepActions } from './step-actions.tsx';

interface Props {
  view: CookView;
  page: CookPage;
}

interface RowsProps {
  label: string;
  timers: (TimerView | FinishedInPlace)[];
  page: CookPage;
}

function Row({ timer, page }: { timer: TimerView | FinishedInPlace; page: CookPage }) {
  const { details, choices } = timer;
  const open = page.openTimer === choices.id;
  const toggle = () => page.toggleTimer(choices.id);
  const inside = (
    <StepDetails {...details}>
      <StepActions choices={choices} page={page} />
    </StepDetails>
  );
  return 'finishedRow' in timer ? (
    <StepRow row={timer.finishedRow} open={open} onPress={toggle}>
      {inside}
    </StepRow>
  ) : (
    <TimerRow row={timer.row} open={open} onToggle={toggle}>
      {inside}
    </TimerRow>
  );
}

function Rows({ label, timers, page }: RowsProps) {
  return (
    <TimerRows label={label}>
      {timers.map((timer) => (
        <Row key={timer.choices.id} timer={timer} page={page} />
      ))}
    </TimerRows>
  );
}

/** Steps already dealt with, folded away, to read again or take back. */
function Finished({ view, page }: Props) {
  const { finished } = view.meal;
  if (finished === 0) return null;
  return (
    <>
      <Button cook expanded={page.showEarlier} onPress={page.toggleEarlier}>
        {page.showEarlier ? 'Hide finished steps' : `Show ${count(finished, 'finished step')}`}
      </Button>
      {page.showEarlier && <Rows label="Finished steps" timers={view.finished} page={page} />}
    </>
  );
}

function Timers({ view, page }: Props) {
  return (
    <section class="cook__group">
      <div class="cook__head">
        <SectionTitle>Timers</SectionTitle>
        <Caption>{view.meal.progress}</Caption>
      </div>
      <Caption>{view.serving}</Caption>
      <FinishedSwitch page={page} />
      {!page.finishedInPlace && <Finished view={view} page={page} />}
      {view.timers.length === 0 && <p>Every step is finished.</p>}
      <Rows label="Timers" timers={view.listed} page={page} />
      <UndoLast page={page} />
      <Button cook disabled={view.nextAloud === null} onPress={page.sayNext}>
        Hear the next one
      </Button>
    </section>
  );
}

function UndoLast({ page }: { page: CookPage }) {
  const { lastDone } = page;
  if (!lastDone) return null;
  return (
    <Button cook onPress={() => page.mark(lastDone, 'undo')}>
      {`Undo: ${lastDone.text}`}
    </Button>
  );
}

/** Everything going on, in one column: what is measured, then every timer in order. */
export function PhoneCook({ view, page }: Props) {
  return (
    <Page title="The cook" label={view.clock} current="cook" meal={page.meal}>
      <Messages view={view} page={page} />
      <LiveData view={view} page={page} />
      <Timers view={view} page={page} />
      <Controls view={view} page={page} />
    </Page>
  );
}
