import { Button } from '../../components/button.tsx';
import { MealSteps } from '../../components/meal-steps.tsx';
import { Page } from '../../components/page.tsx';
import { StepDetails } from '../../components/step-details.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import { TimerRow, TimerRows } from '../../components/timer-row.tsx';
import type { CookView } from '../../cook/cook-view.ts';
import type { TimerView } from '../../cook/timer-view.ts';
import type { CookPage } from '../../cook/use-cook-page.ts';
import { count } from '../../format/words.ts';
import { Controls } from './controls.tsx';
import { LiveData } from './live-data.tsx';
import { Messages } from './messages.tsx';
import { StepActions } from './step-actions.tsx';

interface Props {
  view: CookView;
  page: CookPage;
}

function Rows({ label, timers, page }: { label: string; timers: TimerView[]; page: CookPage }) {
  return (
    <TimerRows label={label}>
      {timers.map(({ row, details, choices }) => (
        <TimerRow
          key={row.id}
          row={row}
          open={page.openTimer === row.id}
          onToggle={() => page.toggleTimer(row.id)}
        >
          <StepDetails {...details}>
            <StepActions choices={choices} page={page} />
          </StepDetails>
        </TimerRow>
      ))}
    </TimerRows>
  );
}

/** Steps already dealt with, to read again or take back. */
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
      <Finished view={view} page={page} />
      {view.timers.length === 0 && <p>Every step is finished.</p>}
      <Rows label="Timers" timers={view.timers} page={page} />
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
    <Page
      title="The cook"
      label={[view.clock, page.meal.name].filter(Boolean).join(' · ')}
      current="cook"
    >
      <MealSteps meal={page.meal} />
      <Messages view={view} page={page} />
      <LiveData view={view} page={page} />
      <Timers view={view} page={page} />
      <Controls view={view} page={page} />
    </Page>
  );
}
