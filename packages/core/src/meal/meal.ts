import { lookup } from '../lookup.ts';
import type { Failed, Problem } from '../problem.ts';
import type { FoodSafety, Plan, PlannedCourse, Recipe, RecipeMap } from '../types.ts';
import { validatePlan } from '../validate/documents.ts';
import { validateRecipe } from '../validate/recipe.ts';
import { adaptedSafely, adaptRecipes } from './adapt.ts';
import { chooseOptions, type Selection } from './choose.ts';
import { flatten, resolveRecipe, type ResolvedRecipe } from './resolve.ts';
import { feeds } from './scale.ts';

/** Something the person should know about the plan that does not stop it. */
export interface Notice {
  kind: 'choice-assumed' | 'too-few-portions';
  recipeId: string;
  message: string;
}

export interface Dish {
  course: PlannedCourse;
  resolved: ResolvedRecipe;
}

/** A plan with its recipes adapted, checked and filled in. Everything else is worked out from it. */
export interface Meal {
  plan: Plan;
  dishes: Dish[];
  /** By recipe id. A recipe used twice is made the same way both times. */
  selections: Readonly<Record<string, Selection>>;
  notices: Notice[];
}

export interface MealOptions {
  foodSafety?: FoodSafety | undefined;
}

export type PreparedMeal = { ok: true; meal: Meal } | Failed;

/** Every recipe the dishes are made of, once each. */
function recipesUsed(dishes: Dish[]): Recipe[] {
  const all = dishes.flatMap(({ resolved }) => flatten(resolved)).map(({ recipe }) => recipe);
  return [...new Map(all.map((recipe) => [recipe.id, recipe])).values()];
}

/** Checks every recipe the dishes use, in the form this meal uses it. */
function recipeProblems(dishes: Dish[], written: RecipeMap, options: MealOptions): Problem[] {
  const used = recipesUsed(dishes);
  const context = {
    recipes: Object.fromEntries(used.map((recipe) => [recipe.id, recipe])),
    foodSafety: options.foodSafety,
  };
  return used.flatMap((recipe) => {
    const { errors } = validateRecipe(recipe, context);
    if (errors.length > 0) {
      return errors.map(({ path, message }) => ({ path: `recipes/${recipe.id}/${path}`, message }));
    }
    return adaptedSafely(lookup(written, recipe.id) ?? recipe, recipe);
  });
}

function choose({ dishes, plan }: Pick<Meal, 'dishes' | 'plan'>, written: RecipeMap) {
  const notices: Notice[] = [];
  const selections = recipesUsed(dishes).map((recipe) => {
    const { selection, assumed } = chooseOptions(recipe, plan.choices, plan.headCount);
    for (const { label, option } of assumed) {
      const message = `${recipe.name}: "${label}" was not chosen, so this plan uses "${option}".`;
      notices.push({ kind: 'choice-assumed', recipeId: recipe.id, message });
    }
    const fed = feeds(lookup(written, recipe.id) ?? recipe, recipe, plan.headCount);
    if (fed < plan.headCount) {
      const message = `${recipe.name} makes enough for ${fed}, and ${plan.headCount} are eating.`;
      notices.push({ kind: 'too-few-portions', recipeId: recipe.id, message });
    }
    return [recipe.id, selection] as const;
  });
  return { selections: Object.fromEntries(selections), notices };
}

export function prepareMeal(
  plan: Plan,
  written: RecipeMap,
  options: MealOptions = {},
): PreparedMeal {
  const problems = validatePlan(plan, { recipes: written }).errors;
  if (problems.length > 0) return { ok: false, errors: problems };
  const { recipes, errors } = adaptRecipes(written, plan.adaptations ?? []);
  if (errors.length > 0) return { ok: false, errors };

  const dishes: Dish[] = [];
  for (const course of plan.courses) {
    for (const id of course.dishes) {
      const resolution = resolveRecipe(id, recipes);
      if (!resolution.ok) return resolution;
      dishes.push({ course, resolved: resolution.resolved });
    }
  }
  const unusable = recipeProblems(dishes, written, options);
  if (unusable.length > 0) return { ok: false, errors: unusable };
  return { ok: true, meal: { plan, dishes, ...choose({ dishes, plan }, written) } };
}
