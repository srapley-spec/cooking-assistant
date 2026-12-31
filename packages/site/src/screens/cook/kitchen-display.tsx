import { Button } from '../../components/button.tsx';
import { KitchenPage } from '../../components/page.tsx';
import { StepCard } from '../../components/step-card.tsx';
import { StepRow, StepRows } from '../../components/step-row.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import type { CookView } from '../../cook/cook-view.ts';
import type { CookPage } from '../../cook/use-cook-page.ts';
import { Controls } from './controls.tsx';
import { FinishedSwitch } from './finished-switch.tsx';
import { LiveData } from './live-data.tsx';
import { Messages } from './messages.tsx';
import { StepActions } from './step-actions.tsx';

interface Props {
  view: CookView;
  page: CookPage;
}

function WholeMeal({ view, page }: Props) {
  const { meal } = view;
  return (
    <section class="cook__column" aria-label="The whole meal" tabIndex={0}>
      <Messages view={view} page={page} />
      <div class="cook__head">
        <SectionTitle>The whole meal</SectionTitle>
        <Caption>{meal.progress}</Caption>
      </div>
      <FinishedSwitch page={page} />
      {meal.earlier > 0 && (
        <Button expanded={page.showEarlier} onPress={page.toggleEarlier}>
          {page.showEarlier ? 'Hide earlier steps' : `Show ${meal.earlier} earlier`}
        </Button>
      )}
      <StepRows label="Steps">
        {meal.rows.map((row) => (
          <StepRow
            key={row.id}
            row={row}
            selected={row.id === meal.selected?.step.id}
            onPress={() => page.select(row.id)}
          />
        ))}
      </StepRows>
    </section>
  );
}

function SelectedStep({ view, page }: Props) {
  const { selected } = view.meal;
  if (!selected) return <p>There are no steps.</p>;
  return (
    <StepCard {...selected.step} heading={selected.heading} now>
      <StepActions choices={selected.choices} page={page} />
      <Button cook onPress={() => page.select(null)}>
        Show what’s next
      </Button>
    </StepCard>
  );
}

/** For an iPad on a stand: the whole meal, the step in front of you, and what is measured. */
export function KitchenDisplay({ view, page }: Props) {
  return (
    <KitchenPage title={`${view.clock} · ${view.serving}`} meal={page.meal}>
      <div class="cook__columns">
        <WholeMeal view={view} page={page} />
        <SelectedStep view={view} page={page} />
        <section class="cook__column" aria-label="Live data" tabIndex={0}>
          <LiveData view={view} page={page} />
          <Controls view={view} page={page} />
        </section>
      </div>
    </KitchenPage>
  );
}
