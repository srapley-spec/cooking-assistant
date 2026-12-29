/** schema.org Recipe markup, for the HomeView's cooking mode and any other reader (interface I11). */
import { otherDiets, type Recipe } from '@cooking-assistant/core';
import type { RecipeSection, RecipeViewModel } from '../recipe/recipe-view-model.ts';

type Instruction = HowToStep | HowToSection;

interface HowToStep {
  '@type': 'HowToStep';
  text: string;
}

interface HowToSection {
  '@type': 'HowToSection';
  name: string;
  itemListElement: HowToStep[];
}

export interface RecipeMarkup {
  '@context': 'https://schema.org';
  '@type': 'Recipe';
  name: string;
  description: string | undefined;
  recipeYield: string;
  recipeCategory: string[] | undefined;
  suitableForDiet: string[] | undefined;
  recipeIngredient: string[];
  recipeInstructions: Instruction[];
  isBasedOn: string | undefined;
}

/** The schema.org names for the diets a recipe can state. Any other diet is left out. */
const DIETS: Partial<Record<string, string>> = {
  vegetarian: 'https://schema.org/VegetarianDiet',
  vegan: 'https://schema.org/VeganDiet',
  'gluten-free': 'https://schema.org/GlutenFreeDiet',
};

function instructions(section: RecipeSection, heading?: string): Instruction[] {
  return section.stages.flatMap(({ name, steps }): Instruction[] => {
    const itemListElement = steps.map(({ text, detail }): HowToStep => ({
      '@type': 'HowToStep',
      text: [text, ...detail].join(' '),
    }));
    const title = [heading, name].filter(Boolean).join(': ');
    return title === ''
      ? itemListElement
      : [{ '@type': 'HowToSection', name: title, itemListElement }];
  });
}

/**
 * Times are left out: a recipe's own summary is words, not a duration, and adding up steps that
 * overlap would state a time nobody measured.
 */
export function toMarkup(recipe: Recipe, view: RecipeViewModel): RecipeMarkup {
  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: view.name,
    description: view.summary,
    recipeYield: `${recipe.serves} servings`,
    recipeCategory: recipe.typeOfMeal,
    // That it is free of an allergen is passed on only once a person has checked all of the dish.
    suitableForDiet: (recipe.diet ?? recipe.checkedFree) && [
      ...otherDiets(recipe).flatMap((diet) => DIETS[diet] ?? []),
      ...view.allergens.flatMap(({ free, isFree }) => (isFree ? (DIETS[free] ?? []) : [])),
    ],
    recipeIngredient: [...view.parts, view].flatMap(({ groups }) =>
      groups.flatMap(({ rows }) => rows.map(({ line }) => line)),
    ),
    recipeInstructions: [
      ...view.parts.flatMap((part) => instructions(part, part.name)),
      ...instructions(view),
    ],
    isBasedOn: view.source.url,
  };
}
