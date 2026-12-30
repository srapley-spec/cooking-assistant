import { LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Page } from '../../components/page.tsx';
import type { DraftOutcome, DraftPage } from '../../draft/use-draft-page.ts';
import { openInRecipes } from '../../catalogue/stored-now.ts';
import { ROUTES } from '../../routes.ts';
import { CheckDraft } from './draft-editor.tsx';

function Outcome({ outcome }: { outcome: DraftOutcome }) {
  if (outcome.kind === 'thrown-away') {
    return (
      <Card>
        <p role="status">The draft is gone. Nothing was saved.</p>
        <LinkButton href={ROUTES.drafts}>Back to drafts</LinkButton>
      </Card>
    );
  }
  return (
    <Card tone="accent">
      <p role="status">Saved. It is in Recipes now, and search will find it.</p>
      <LinkButton kind="primary" href={openInRecipes(outcome.recipe)}>
        Open the recipe
      </LinkButton>
      <LinkButton href={ROUTES.drafts}>Back to drafts</LinkButton>
    </Card>
  );
}

export function DraftScreen({ page }: { page: DraftPage }) {
  const { loading, outcome, finish } = page;
  return (
    <Page title="Check the draft" label="Draft · not saved yet" current="add" wide>
      {!outcome && (
        <a class="text-link" href={ROUTES.drafts}>
          Back to drafts
        </a>
      )}
      {outcome ? (
        <Outcome outcome={outcome} />
      ) : (
        <LoadedView state={loading.state}>
          {({ draft, categories, saved }) => (
            <CheckDraft draft={draft} categories={categories} saved={saved} finish={finish} />
          )}
        </LoadedView>
      )}
    </Page>
  );
}
