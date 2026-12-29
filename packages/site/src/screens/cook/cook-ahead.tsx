import { LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { CookNext } from '../../components/cook-next.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MealSteps } from '../../components/meal-steps.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import type { PlanPage } from '../../plan/use-plan-page.ts';
import { ROUTES } from '../../routes.ts';
import { First, StepsInPlace } from '../plan/plan-steps.tsx';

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
      onStart={page.start}
    />
  );
}

/** A cook nobody has started: what it will do, and the one button that starts it. */
export function CookAhead({ page, busy }: StartProps) {
  const { meal } = page;
  return (
    <Page title="The cook" label={meal.name || 'Not started'} current="cook">
      <MealSteps meal={meal} />
      <Notice>{page.problem}</Notice>
      <LoadedView state={page.state}>
        {({ view }) => (
          <>
            <p>
              Not started yet. These are the steps it will take you through. Look around as much as
              you like: nothing starts until you press the button.
            </p>
            <First view={view} />
            <Start page={page} busy={busy} />
            <StepsInPlace view={view} />
          </>
        )}
      </LoadedView>
    </Page>
  );
}
