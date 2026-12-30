/** The whole site in one page. Every screen is the site's own. */
import { recipePath } from '../../site/src/routes.ts';
import { toneOf } from '../../site/src/library/dish-look.ts';
import { RecipePage } from '../../site/src/recipe-page/recipe-page.tsx';
import { RecipePageActions } from '../../site/src/recipe-page/recipe-page-actions.tsx';
import { toRecipeView } from '../../site/src/recipe/recipe-view-model.ts';
import { useStore, type Services } from '../../site/src/services.ts';
import { App } from '../../site/src/start.tsx';
import type { Catalogue } from '../../site/src/catalogue/catalogue.ts';
import { ROUTES } from '../../site/src/routes.ts';
import invented from '../invented.json' with { type: 'json' };
import type { PageAddress } from './address.ts';
import './preview.css';

interface PreviewProps {
  services: Services;
  address: PageAddress;
  catalogue: Catalogue;
}

export function Preview({ services, address, catalogue }: PreviewProps) {
  const opened = useStore(address.opened);
  const { recipes } = catalogue;
  const recipe = Object.values(recipes).find(({ id }) => recipePath(id) === address.path);
  const view = recipe && toRecipeView(recipe, recipes);
  return (
    <>
      {address.path === ROUTES.home && <p class="preview-note">{invented.note}</p>}
      {view ? (
        <RecipePage
          key={opened}
          recipe={view}
          actions={
            <RecipePageActions
              services={services}
              recipe={{ ...view, tone: toneOf(catalogue, recipe) }}
            />
          }
        />
      ) : (
        <App key={opened} services={services} />
      )}
    </>
  );
}
