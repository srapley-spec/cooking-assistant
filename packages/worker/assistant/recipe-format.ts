/** What a recipe, a step or an ingredient has to look like, for a model that has to write one. */
import common from '../../../schemas/common.schema.json';
import recipe from '../../../schemas/recipe.schema.json';

export const RECIPE_FORMAT = { 'recipe.schema.json': recipe, 'common.schema.json': common };
