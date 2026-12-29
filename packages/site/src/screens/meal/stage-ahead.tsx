import { LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { MealSteps } from '../../components/meal-steps.tsx';
import { Page } from '../../components/page.tsx';
import { Caption, CardTitle } from '../../components/text.tsx';
import type { StageToCome } from '../../meal/stage-ahead.tsx';
import { cookedAs } from '../../meal/meal-steps.ts';
import type { Meal } from '../../meal/use-meal.ts';
import { ROUTES, withQuery } from '../../routes.ts';

const STAGES: Record<StageToCome, { title: string; holds: string[] }> = {
  adjust: {
    title: 'Adjust this meal',
    holds: [
      'Ask for changes to this one meal, such as a vegetarian guest or only one oven.',
      'Each change is proposed for you to accept or reject. The recipes stay as they are.',
      'You can leave this out.',
    ],
  },
  plan: {
    title: 'The plan',
    holds: [
      'One timeline for the whole meal, worked back from when you eat.',
      'Each step opens to what you need and what to do. Allergies and clashes come first.',
      'What can be done the day before has its own timers.',
    ],
  },
  shop: {
    title: 'To buy',
    holds: [
      'One list for the whole meal, worked out from the plan.',
      'Tick what is in the house, and send the rest to Reminders. You can leave this out.',
    ],
  },
  cook: {
    title: 'The cook',
    holds: [
      'Every timer in order, with what to do when each one ends.',
      'Probe temperatures, the ovens, and buttons to run late or add a timer.',
      'Nothing starts until you say so.',
    ],
  },
  after: {
    title: 'After the meal',
    holds: [
      'Hearts, a line to remember and photos of the food.',
      'Talk the meal over, then accept or reject the changes it proposes to the recipes.',
      'Publish a record of the cook, if you want to.',
    ],
  },
};

function Unplanned({ meal: { steps } }: { meal: Meal }) {
  return (
    <>
      <Caption>There is nothing here yet, because this meal has not been planned.</Caption>
      {steps.slice(0, 1).map(({ href }) => (
        <LinkButton key={href} kind="primary" href={href}>
          Choose what to eat
        </LinkButton>
      ))}
    </>
  );
}

function Unstarted({ meal }: { meal: Meal }) {
  const cook = cookedAs(meal);
  if (cook) {
    return (
      <LinkButton kind="primary" href={withQuery(ROUTES.debrief, { id: cook })}>
        Say how it went
      </LinkButton>
    );
  }
  return (
    <>
      <Caption>There is nothing here yet, because this meal has not been cooked.</Caption>
      <LinkButton kind="primary" href={meal.cookHref}>
        See the cook
      </LinkButton>
    </>
  );
}

/** What a stage will hold once the meal gets there. */
export function StageAhead({ stage, meal }: { stage: StageToCome; meal: Meal }) {
  const { title, holds } = STAGES[stage];
  return (
    <Page title={title} label={meal.name}>
      <MealSteps meal={meal} />
      <Card>
        <CardTitle>What will be here</CardTitle>
        <ul>
          {holds.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Card>
      {meal.plan === undefined ? <Unplanned meal={meal} /> : <Unstarted meal={meal} />}
    </Page>
  );
}
