/** Changing one saved recipe for good, with the assistant's help or by saying who can eat it. */
import {
  adaptRecipes,
  type Declared,
  type Proposal,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import { declareRecipe } from '../api/recipes.ts';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { useProposals, type Proposals } from '../assistant/use-proposals.ts';
import { describeChanges } from '../assistant/words.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { toRecipeView, type RecipeViewModel } from '../recipe/recipe-view-model.ts';
import { useServices } from '../services.ts';

export type DeclaredList = keyof Declared;

export interface OpenRecipe {
  /** Null when there is no such recipe. */
  shown: RecipeViewModel | null;
  /** What this recipe itself says. What its parts say is on their own pages. */
  declared: Record<DeclaredList, string[]>;
}

export interface ChangePage {
  recipe: Loaded<OpenRecipe>;
  conversation: Conversation;
  proposals: Proposals;
  saving: boolean;
  problem: string | null;
  /** Answers whether it was saved. */
  declare: (list: DeclaredList, entries: string[]) => Promise<boolean>;
}

/** The recipes once these changes are saved, so that the screen shows what the person now has. */
export function withChanges(recipes: RecipeMap, saved: Proposal[]): RecipeMap {
  const changes = saved.flatMap(({ change }) => (change ? [{ ...change, reason: '' }] : []));
  return adaptRecipes(recipes, changes).recipes;
}

const toOpen = ({ recipes }: Catalogue, id: string): OpenRecipe => {
  const recipe: Recipe | undefined = Object.hasOwn(recipes, id) ? recipes[id] : undefined;
  return {
    shown: recipe ? toRecipeView(recipe, recipes) : null,
    declared: { contains: recipe?.contains ?? [], diet: recipe?.diet ?? [] },
  };
};

export function useChangePage(id: string): ChangePage {
  const { api, loadCatalogue } = useServices();
  const { state, change } = useLoaded(loadCatalogue);
  const { saving, problem, run } = useSaving();
  const proposals = useProposals({ recipe: id }, (saved) =>
    change((was) => ({ ...was, recipes: withChanges(was.recipes, saved) })),
  );
  const conversation = useAssistant({
    job: 'change-recipe',
    context: () => ({ recipe: id }),
    inWords: describeChanges,
    onReply: proposals.loading.reload,
  });

  const declare = (list: DeclaredList, entries: string[]) =>
    run(async () => {
      await declareRecipe(api, id, { [list]: entries });
      change((was) => {
        const recipe = was.recipes[id];
        if (!recipe) return was;
        return { ...was, recipes: { ...was.recipes, [id]: { ...recipe, [list]: entries } } };
      });
    });

  return {
    recipe: state.kind === 'ready' ? { kind: 'ready', value: toOpen(state.value, id) } : state,
    ...{ conversation, proposals, saving, problem, declare },
  };
}
