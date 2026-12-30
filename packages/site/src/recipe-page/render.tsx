/** Run by the build, not by the browser: turns each recipe into the files at its address. */
import type { Recipe } from '@cooking-assistant/core';
import { renderToString } from 'preact-render-to-string';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { lookOf } from '../library/dish-look.ts';
import { toRecipeView } from '../recipe/recipe-view-model.ts';
import { ACTIONS_PLACE, placeData } from './actions-place.ts';
import { AsBuilt } from './as-built.tsx';
import { RecipePage } from './recipe-page.tsx';
import { toMarkup } from './structured-data.ts';
import { toText } from './text-copy.ts';

export interface RenderedRecipe {
  title: string;
  body: string;
  /** Safe to place inside a script element: no text in it can close the element. */
  markup: string;
  text: string;
}

type Built = Pick<Catalogue, 'recipes' | 'categories' | 'found'>;

export function renderRecipe(recipe: Recipe, catalogue: Built): RenderedRecipe {
  const view = toRecipeView(recipe, catalogue.recipes);
  const named = { ...view, ...lookOf(catalogue, recipe) };
  const place = (
    <div id={ACTIONS_PLACE} {...placeData(named)}>
      <AsBuilt recipe={named} />
    </div>
  );
  return {
    title: view.name,
    body: renderToString(<RecipePage recipe={view} actions={place} />),
    markup: JSON.stringify(toMarkup(recipe, view)).replaceAll('<', '\\u003c'),
    text: toText(view),
  };
}
