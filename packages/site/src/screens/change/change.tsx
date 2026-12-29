import type { ChangePage, OpenRecipe } from '../../change/use-change-page.ts';
import { openInRecipes } from '../../catalogue/stored-now.ts';
import { AssistantCard } from '../../components/assistant-card.tsx';
import { LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Section, SideBySide } from '../../components/layout.tsx';
import { CookedBox } from '../../components/cooked-box.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Page } from '../../components/page.tsx';
import { ProposalsFrom } from '../../components/proposals-from.tsx';
import { RecipeDetails } from '../../components/recipe-details.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import { WhoCanEatIt } from './who-can-eat-it.tsx';

const NONE_YET = 'What would change is shown here first, before and after.';

function Added({ added: { id, name } }: { added: NonNullable<ChangePage['proposals']['added']> }) {
  return (
    <Card tone="accent">
      <p role="status">{`${name} is saved as a new recipe. This one is as it was.`}</p>
      <LinkButton kind="primary" href={openInRecipes(id)}>
        Open the new recipe
      </LinkButton>
    </Card>
  );
}

function ChangeIt({ page }: { page: ChangePage }) {
  return (
    <>
      <AssistantCard
        {...page.conversation}
        title="What would you like to change?"
        placeholder="For example: use less sugar, or make this gluten-free."
        has="It already has the recipe. Saved recipes are public, so leave out anything about people."
      />
      <Section>
        <SectionTitle>What would change</SectionTitle>
        {page.proposals.added && <Added added={page.proposals.added} />}
        <ProposalsFrom proposals={page.proposals} empty={NONE_YET} together />
        <Caption>The assistant cannot lower a food-safety temperature.</Caption>
      </Section>
    </>
  );
}

function OpenToChange({
  page,
  open: { shown, declared, recipe, cooked },
}: {
  page: ChangePage;
  open: OpenRecipe;
}) {
  if (!shown) return <p>This recipe is not here any more.</p>;
  return (
    <SideBySide
      first={<ChangeIt page={page} />}
      second={
        <>
          <Section>
            <SectionTitle>The recipe now</SectionTitle>
            {cooked !== undefined && <CookedBox cooked={cooked} madeUp={shown.madeUp} />}
            <RecipeDetails recipe={shown} />
            <LinkButton href={openInRecipes(shown.id)}>Open the recipe</LinkButton>
          </Section>
          <WhoCanEatIt page={page} declared={declared} recipe={recipe} />
        </>
      }
    />
  );
}

/** A saved recipe, changed for good. Nothing is saved until the person has seen it and says so. */
export function Change({ page }: { page: ChangePage }) {
  const { recipe } = page;
  const name = recipe.kind === 'ready' ? recipe.value.shown?.name : undefined;
  return (
    <Page title={name ?? 'Change a recipe'} label="Change this recipe" current="recipes" wide>
      <LoadedView state={recipe}>{(open) => <OpenToChange page={page} open={open} />}</LoadedView>
    </Page>
  );
}
