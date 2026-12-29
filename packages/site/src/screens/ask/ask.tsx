import type { AskPage, AskedStep } from '../../ask/use-ask-page.ts';
import { AskAboutStep } from '../../components/ask-about-step.tsx';
import { Card } from '../../components/card.tsx';
import { HandOffCard } from '../../components/hand-off-card.tsx';
import { SideBySide } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MealSteps } from '../../components/meal-steps.tsx';
import { Page } from '../../components/page.tsx';
import { StepDetails } from '../../components/step-details.tsx';
import { CardTitle } from '../../components/text.tsx';

function Step({ step }: { step: AskedStep | null }) {
  if (!step) return <p>This step is no longer in the plan.</p>;
  return (
    <Card>
      <CardTitle>{step.text}</CardTitle>
      <StepDetails {...step.details} />
    </Card>
  );
}

/** One step, and two ways to ask about it: typed here, or aloud to your own assistant. */
export function Ask({ page }: { page: AskPage }) {
  return (
    <Page title="Ask about a step" wide>
      <MealSteps meal={page.meal} />
      <SideBySide
        first={<LoadedView state={page.step.state}>{(step) => <Step step={step} />}</LoadedView>}
        second={
          <>
            <AskAboutStep about={page.about} />
            <HandOffCard
              {...page.handOff}
              title="Talk to your assistant, by voice"
              has="the meal, its timers and the probes. It can start a timer or move the schedule when you ask."
              comesBackTo="this step. Anything it changed is marked until you confirm it."
            />
          </>
        }
      />
    </Page>
  );
}
