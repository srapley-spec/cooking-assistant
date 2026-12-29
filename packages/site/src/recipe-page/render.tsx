/** Run by the build, not by the browser: turns each recipe into the files at its address. */
import type { Recipe, RecipeMap } from '@cooking-assistant/core';
import { renderToString } from 'preact-render-to-string';
import { toRecipeView } from '../recipe/recipe-view-model.ts';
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

export function renderRecipe(recipe: Recipe, recipes: RecipeMap): RenderedRecipe {
  const view = toRecipeView(recipe, recipes);
  return {
    title: view.name,
    body: renderToString(<RecipePage recipe={view} />),
    markup: JSON.stringify(toMarkup(recipe, view)).replaceAll('<', '\\u003c'),
    text: toText(view),
  };
}
