/** Changing one saved recipe for good, with the assistant's help or by saying who can eat it. */
import {
  adaptRecipes,
  checksStillTrueIn,
  withCheck,
  type Declaration,
  type DeclaredList,
  type Proposal,
  type Recipe,
  type RecipeMap,
} from '@cooking-assistant/core';
import { declareRecipe } from '../api/recipes.ts';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { useProposals, type Proposals } from '../assistant/use-proposals.ts';
import { describeChanges } from '../assistant/words.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { cookedHere } from '../library/cooked-here.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import type { ProblemWords } from '../loading/problem-text.ts';
import { useSaving } from '../loading/use-saving.ts';
import { toRecipeView, type RecipeViewModel } from '../recipe/recipe-view-model.ts';
import { useServices } from '../services.ts';

/** What was checked for an allergen has a button of its own, not a list. */
export type ListedOnScreen = Exclude<DeclaredList, 'checkedFree'>;

export interface OpenRecipe {
  /** Null when there is no such recipe. */
  shown: RecipeViewModel | null;
  /** What this recipe itself says, or null where it says nothing, which is not an empty list. What its parts say is on their own pages. */
  declared: Record<ListedOnScreen, string[] | null>;
  recipe: Recipe | undefined;
  /** Undefined where it is not known. */
  cooked: boolean | undefined;
}

export interface ChangePage {
  recipe: Loaded<OpenRecipe>;
  conversation: Conversation;
  proposals: Proposals;
  saving: boolean;
  problem: string | null;
  /** Answers whether it was saved. */
  declare: (declared: Declaration) => Promise<boolean>;
  /** Asks how it could be made free of an allergen it has. The answer comes as a suggestion. */
  askHow: (free: string) => void;
}

/** The recipes once these changes are saved, so that the screen shows what the person now has. */
export function withChanges(recipes: RecipeMap, saved: Proposal[]): RecipeMap {
  const changes = saved.flatMap(({ change }) => (change ? [{ ...change, reason: '' }] : []));
  return checksStillTrueIn(recipes, adaptRecipes(recipes, changes).recipes);
}

const CHANGED_SINCE: ProblemWords = {
  conflict:
    'This recipe has changed since it was shown here, so nothing was saved. Close it, open it again and read what is new.',
};

const toOpen = (catalogue: Catalogue, id: string): OpenRecipe => {
  const { recipes } = catalogue;
  const recipe: Recipe | undefined = Object.hasOwn(recipes, id) ? recipes[id] : undefined;
  return {
    shown: recipe ? toRecipeView(recipe, recipes) : null,
    recipe,
    cooked: recipe && cookedHere(catalogue, recipe),
    declared: { contains: recipe?.contains ?? null, diet: recipe?.diet ?? null },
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

  const declare = (declared: Declaration) =>
    run(async () => {
      const entries = await declareRecipe(api, id, declared);
      change((was) => {
        const recipe = was.recipes[id];
        if (!recipe) return was;
        const { list, entry, on, foods } = declared;
        const after =
          list === 'checkedFree'
            ? withCheck(recipe, entry, on, foods)
            : { ...recipe, [list]: entries };
        return { ...was, recipes: { ...was.recipes, [id]: after } };
      });
    }, CHANGED_SINCE);

  const askHow = (free: string) => {
    conversation.ask(`Say how this can be made ${free}, as a footnote. Leave the recipe as it is.`);
    // The answer is at the top of the page, and what was pressed is near the bottom.
    scrollTo({ top: 0 });
  };

  return {
    recipe: state.kind === 'ready' ? { kind: 'ready', value: toOpen(state.value, id) } : state,
    ...{ conversation, proposals, saving, problem, declare, askHow },
  };
}
