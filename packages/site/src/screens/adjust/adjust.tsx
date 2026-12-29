import type { AdjustPage, MealSet } from '../../adjust/use-adjust-page.ts';
import { AssistantCard } from '../../components/assistant-card.tsx';
import { LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Section, SideBySide } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MealSteps } from '../../components/meal-steps.tsx';
import { Page } from '../../components/page.tsx';
import { ProposalsFrom } from '../../components/proposals-from.tsx';
import { Caption, CardTitle, SectionTitle } from '../../components/text.tsx';

const NONE_YET =
  'Nothing has come back yet. Ask for a change here, or if you talked it through by voice, ask your assistant to save the changes.';

function AlreadySet({ meal }: { meal: MealSet }) {
  return (
    <>
      <MealSteps steps={meal.steps} />
      <Card>
        <CardTitle>Set in the app</CardTitle>
        <p>{meal.summary}</p>
        <Caption>
          Simple changes never need the assistant: drop a dish, change the number of people, move
          the time.
        </Caption>
        <LinkButton href={meal.changeHref}>Change these</LinkButton>
      </Card>
    </>
  );
}

/** Changes for this one meal. The recipes themselves stay as they are. */
export function Adjust({ page }: { page: AdjustPage }) {
  return (
    <Page title="Adjust this meal" current="home" wide>
      <p>
        This step is optional. What you change here is for this meal only, and flows into the plan
        and the shopping list.
      </p>
      <SideBySide
        first={
          <>
            <LoadedView state={page.meal.state}>{(meal) => <AlreadySet meal={meal} />}</LoadedView>
            <AssistantCard
              {...page.conversation}
              title="Ask for a change"
              placeholder="For example: one guest is vegetarian, and we only have one oven."
              has="It already has the recipes, last time’s notes and your kitchen list."
            />
          </>
        }
        second={
          <Section>
            <SectionTitle>Proposed for this meal</SectionTitle>
            <ProposalsFrom proposals={page.proposals} empty={NONE_YET} />
            <LinkButton kind="primary" href={page.planHref}>
              Next: see the plan
            </LinkButton>
            <Caption>
              The app rebuilds the timeline, checks for clashes and keeps the food-safety
              temperatures. The assistant cannot lower those.
            </Caption>
          </Section>
        }
      />
    </Page>
  );
}
