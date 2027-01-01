import { AskHere } from '../../components/ask-about-step.tsx';
import { AloudSwitch } from '../../components/aloud-switch.tsx';
import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { NewTimer } from '../../components/new-timer.tsx';
import {
  PaceStep,
  PaceSteps,
  type PaceAction,
  type PaceStepView,
} from '../../components/pace-step.tsx';
import { Page } from '../../components/page.tsx';
import { Caption, CardTitle, SectionTitle } from '../../components/text.tsx';
import type { CookView } from '../../cook/cook-view.ts';
import type { PaceView } from '../../cook/pace-view.ts';
import type { CookPage } from '../../cook/use-cook-page.ts';
import { count } from '../../format/words.ts';
import { Speaker } from './controls.tsx';
import { Finish } from './finish.tsx';
import { LiveData, OvensOnly } from './live-data.tsx';
import { Messages } from './messages.tsx';

interface Props {
  view: CookView;
  own: PaceView;
  page: CookPage;
}

interface NeedsProps {
  lines: string[];
  open: boolean;
  onToggle: (open: boolean) => void;
}

/** Everything to get out, before anything else. */
function Needs({ lines, open, onToggle }: NeedsProps) {
  if (lines.length === 0) return null;
  return (
    <Card>
      <CardTitle>You need</CardTitle>
      {open && <NeedsList lines={lines} />}
      <Button expanded={open} onPress={() => onToggle(!open)}>
        {open ? 'Hide what you need' : `Show all ${count(lines.length, 'thing')} you need`}
      </Button>
    </Card>
  );
}

function NeedsList({ lines }: { lines: string[] }) {
  return (
    <ul class="own-pace__needs">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

/** What pressing each kind of button does. */
function pressOf({ choices }: PaceStepView, page: CookPage) {
  const { id } = choices;
  return (action: PaceAction): (() => void) => {
    if (action.kind === 'more') return () => page.giveTime(id, action.minutes);
    const others = {
      start: () => page.start(id, true),
      stop: () => page.start(id, false),
      done: () => page.mark(choices, 'done'),
      skip: () => page.mark(choices, 'skipped'),
      undo: () => page.mark(choices, 'undo'),
    };
    return others[action.kind];
  };
}

/** A mark is kept with no signal, so only what needs the Worker waits while something is saving. */
const needsWorker = ({ kind }: PaceAction): boolean => kind !== 'done' && kind !== 'skip';
const lookOf = (kind: PaceAction['kind'], first: boolean) => {
  if (kind === 'skip') return 'quiet';
  return first ? 'primary' : 'secondary';
};

/** Whatever a step allows, with the one thing to do next first and largest. */
function Actions({ step, page }: { step: PaceStepView; page: CookPage }) {
  const press = pressOf(step, page);
  return (
    <>
      {step.actions.map((action, index) => (
        <Button
          key={action.kind}
          kind={lookOf(action.kind, index === 0)}
          cook
          disabled={needsWorker(action) && page.saving}
          label={`${action.label}: ${step.text}`}
          onPress={press(action)}
        >
          {action.label}
        </Button>
      ))}
    </>
  );
}

function Steps({ own, page }: Omit<Props, 'view'>) {
  return (
    <section class="cook__group">
      <div class="cook__head">
        <SectionTitle>Steps</SectionTitle>
        <Caption>{own.progress}</Caption>
      </div>
      <Caption>Work down the list in your own time. A timer runs only once you start it.</Caption>
      <PaceSteps label="Steps">
        {own.steps.map((step) => (
          <PaceStep key={step.id} step={step}>
            <Actions step={step} page={page} />
            {step.finished === null && (
              <AskHere about={{ step: step.id, cook: own.cook }} text={step.text} />
            )}
          </PaceStep>
        ))}
      </PaceSteps>
    </section>
  );
}

/**
 * One dish, at the cook's own pace, at any width: what to get out, then every step in order with
 * what can be done about it on the step itself. What is measured comes after, for when it is wanted.
 */
export function OwnPace({ view, own, page }: Props) {
  return (
    <Page title="The cook" label={view.clock} current="cook" meal={page.meal}>
      <Messages view={view} page={page} />
      {/* Open until the first step is dealt with, unless somebody has chosen. */}
      <Needs lines={own.needs} open={page.showNeeds ?? own.untouched} onToggle={page.toggleNeeds} />
      <Steps own={own} page={page} />
      {own.usesProbes ? (
        <LiveData view={view} page={page} />
      ) : (
        <OvensOnly view={view} page={page} />
      )}
      <Card>
        <CardTitle>Add a timer</CardTitle>
        <NewTimer disabled={page.saving} onAdd={page.addTimer} />
      </Card>
      <Card>
        <AloudSwitch {...page.aloud} />
      </Card>
      <Speaker view={view} page={page} />
      <Finish page={page} isMeal={view.isMeal} />
    </Page>
  );
}
