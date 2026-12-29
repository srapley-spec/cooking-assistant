import { Button, LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { MealSteps } from '../../components/meal-steps.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import type { CookPage } from '../../cook/use-cook-page.ts';
import { ROUTES, withQuery } from '../../routes.ts';

/** For trying timers and alerts on a real device before cooking anything. */
function TryIt({ page }: { page: CookPage }) {
  return (
    <Card>
      <SectionTitle>Try it with an invented meal</SectionTitle>
      <Caption>
        Half an hour of made-up steps, to see how timers and alerts work. Don’t cook from it.
      </Caption>
      <Button cook disabled={page.saving} onPress={() => page.startExample('home')}>
        Start it at home
      </Button>
      <Button cook disabled={page.saving} onPress={() => page.startExample('away')}>
        Start it somewhere else
      </Button>
    </Card>
  );
}

function NothingOn({ page }: { page: CookPage }) {
  return (
    <>
      <LinkButton cook href={ROUTES.home}>
        Find a planned meal on Home
      </LinkButton>
      <TryIt page={page} />
    </>
  );
}

export function NoCook({ page }: { page: CookPage }) {
  return (
    <Page title="The cook" current="cook">
      {page.isAboutMeal && <MealSteps meal={page.meal} />}
      <Notice>{page.problem}</Notice>
      <p>{page.message}</p>
      {page.finished && (
        <LinkButton cook kind="primary" href={withQuery(ROUTES.debrief, { id: page.finished })}>
          Say how it went
        </LinkButton>
      )}
      {page.idle && <NothingOn page={page} />}
    </Page>
  );
}
