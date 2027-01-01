import { LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { CookNext } from '../../components/cook-next.tsx';
import { HowMuch } from '../../components/how-much.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { cookedAs } from '../../meal/meal-steps.ts';
import type { PlanPage } from '../../plan/use-plan-page.ts';
import type { PlanView } from '../../plan/plan-view.ts';
import { ROUTES, withQuery } from '../../routes.ts';
import { First, StepsInPlace } from '../plan/plan-steps.tsx';

/** Until it is known whether the meal has been cooked, neither can be said. */
const WAITING = { kind: 'loading' } as const;

interface StartProps {
  page: PlanPage;
  /** Another meal is being cooked, and there can only be one at a time. */
  busy: boolean;
}

function Start({ page, busy }: StartProps) {
  if (busy) {
    return (
      <Card tone="planned">
        <p>Another meal is being cooked. This one can start when that has finished.</p>
        <LinkButton href={ROUTES.cook}>Open the meal being cooked</LinkButton>
      </Card>
    );
  }
  return (
    <CookNext
      primary
      meal={page.meal}
      start="Start the cook"
      disabled={page.saving}
      isUnsized={page.howMuch?.isOpen ?? false}
      onStart={page.start}
    />
  );
}

/** What the cook will do, and the one button that starts it. */
function ToCome({ page, busy, view }: StartProps & { view: PlanView }) {
  return (
    <>
      <p>
        Not started yet. These are the steps it will take you through. Look around as much as you
        like: nothing starts until you press the button.
      </p>
      <First view={view} />
      <HowMuch page={page.howMuch} saving={page.saving} />
      <Start page={page} busy={busy} />
    </>
  );
}

/** Reached while another meal is being cooked, when that one has the live screen. */
function Over({ cook }: { cook: string }) {
  return (
    <LinkButton kind="primary" href={withQuery(ROUTES.debrief, { id: cook })}>
      Say how it went
    </LinkButton>
  );
}

/** The cook of a meal that is not being cooked, shown from its plan. */
export function CookAhead({ page, busy }: StartProps) {
  const { meal } = page;
  const over = cookedAs(meal);
  return (
    <Page title="The cook" current="cook" meal={meal}>
      <Notice>{page.problem}</Notice>
      <LoadedView state={meal.settled ? page.state : WAITING}>
        {({ view }) => (
          <>
            {over ? <Over cook={over} /> : <ToCome page={page} busy={busy} view={view} />}
            <StepsInPlace view={view} />
          </>
        )}
      </LoadedView>
    </Page>
  );
}
