import type { Recipe, RecipeMap } from '@cooking-assistant/core';
import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { CookedMark } from '../../components/cooked-mark.tsx';
import { RecipeDetails } from '../../components/recipe-details.tsx';
import { Caption, Label, SectionTitle } from '../../components/text.tsx';
import type { Marked } from '../../draft/draft-view.ts';
import type { DraftEditor } from '../../draft/use-draft-page.ts';
import { tagsText } from '../../library/library-text.ts';
import { toRecipeView } from '../../recipe/recipe-view-model.ts';

/** A part of a draft has no page yet, so its name leads to it on this one. */
const inThisDraft = (id: string): string => `#${id}`;

const byId = (recipes: Recipe[]): RecipeMap =>
  Object.fromEntries(recipes.map((recipe) => [recipe.id, recipe]));

/** Only what is doubtful, so a recipe with nothing marked is read once and saved. */
function ToCheck({ marked }: { marked: Marked[] }) {
  if (marked.length === 0) return null;
  return (
    <Card tone="accent">
      <Label>Check these</Label>
      <ul class="recipe__gaps">
        {marked.map(({ path, text, why }) => (
          <li key={path}>
            {text}
            {why.map((reason) => (
              <Caption key={reason}>{reason}</Caption>
            ))}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function HowItIsSaved({ editor }: { editor: DraftEditor }) {
  const filed = tagsText(editor.filing);
  return (
    <Card>
      <p>
        {`Filed under: ${filed || 'nothing yet'}`}
        {filed && editor.isFilingSuggested && (
          <Caption>Suggested. Edit it if it does not fit.</Caption>
        )}
      </p>
      <p>
        Saved as <CookedMark cooked={editor.cooked} />
      </p>
    </Card>
  );
}

/** The draft drawn as the recipe it will be, with one way in to change it. */
export function DraftCard({ editor, edit }: { editor: DraftEditor; edit: () => void }) {
  const { recipe, parts } = editor.content;
  const view = toRecipeView(recipe, byId([recipe, ...parts]), inThisDraft);
  return (
    <>
      <SectionTitle>{recipe.name}</SectionTitle>
      <ToCheck marked={editor.view.marked} />
      <RecipeDetails recipe={view} />
      <HowItIsSaved editor={editor} />
      <Button onPress={edit}>Edit the recipe</Button>
    </>
  );
}
