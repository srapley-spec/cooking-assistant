import { AssistantCard } from '../../components/assistant-card.tsx';
import { LinkButton } from '../../components/button.tsx';
import { ManyChoices } from '../../components/choices.tsx';
import { Page } from '../../components/page.tsx';
import { Caption } from '../../components/text.tsx';
import { invitable } from '../../menu/who-is-coming.ts';
import type { NewRecipePage } from '../../new-recipe/use-new-recipe-page.ts';
import { ROUTES, withQuery } from '../../routes.ts';

function WhoIsEating({ page: { people, eating, setEating } }: { page: NewRecipePage }) {
  const listed = people.kind === 'ready' ? invitable(people.value) : [];
  if (listed.length === 0) return null;
  return (
    <>
      <ManyChoices label="Who is eating?" options={listed} selected={eating} onToggle={setEating} />
      <Caption>
        It leaves out what they can’t have. With nobody chosen, that is everyone in{' '}
        <a href={ROUTES.people}>People</a>.
      </Caption>
    </>
  );
}

/** For a recipe that does not exist yet. It makes a draft, like every other way of adding one. */
export function NewRecipe({ page }: { page: NewRecipePage }) {
  return (
    <Page title="Ask for a new recipe" current="add">
      <AssistantCard
        {...page.conversation}
        title="What would you like to eat?"
        placeholder="A chicken traybake for four, in under an hour."
        has="It makes one up for you to look over. Nothing is saved until you save it."
        next={
          page.draft && (
            <LinkButton kind="primary" href={withQuery(ROUTES.drafts, { id: page.draft })}>
              Look at the recipe
            </LinkButton>
          )
        }
      >
        <WhoIsEating page={page} />
      </AssistantCard>
      <Caption>
        Already have the recipe? <a href={ROUTES.add}>Add it from a photo or a link</a>.
      </Caption>
    </Page>
  );
}
