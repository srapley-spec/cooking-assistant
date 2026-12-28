import { Button } from '../../components/button.tsx';
import { Page } from '../../components/page.tsx';
import { StepDetails } from '../../components/step-details.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import { TimerRow, TimerRows } from '../../components/timer-row.tsx';
import type { CookView } from '../../cook/cook-view.ts';
import type { CookPage } from '../../cook/use-cook-page.ts';
import { Controls } from './controls.tsx';
import { LiveData } from './live-data.tsx';
import { Messages } from './messages.tsx';
import { StepActions } from './step-actions.tsx';

interface Props {
  view: CookView;
  page: CookPage;
}

function Timers({ view, page }: Props) {
  return (
    <section class="cook__group">
      <SectionTitle>Timers</SectionTitle>
      <Caption>{view.serving}</Caption>
      {view.timers.length === 0 && <p>Every step is finished.</p>}
      <TimerRows label="Timers">
        {view.timers.map(({ row, details, choices }) => (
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
    <Page title="The cook" label={view.clock} current="cook">
      <Messages view={view} page={page} />
      <LiveData view={view} page={page} />
      <Timers view={view} page={page} />
      <Controls view={view} page={page} />
    </Page>
  );
}
