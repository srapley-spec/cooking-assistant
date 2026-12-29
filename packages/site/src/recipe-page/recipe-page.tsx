import { Page } from '../components/page.tsx';
import { RecipeDetails } from '../components/recipe-details.tsx';
import type { RecipeViewModel } from '../recipe/recipe-view-model.ts';

/** One recipe at its own address, complete without any script. */
export function RecipePage({ recipe }: { recipe: RecipeViewModel }) {
  return (
    <Page title={recipe.name} label={recipe.kind} current="recipes" wide>
      <RecipeDetails recipe={recipe} />
    </Page>
  );
}
