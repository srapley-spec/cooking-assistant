/** What a person has to check about the temperatures in a recipe a model wrote down. */
import type { DraftFlag, FoodSafety, Recipe } from '@cooking-assistant/core';
import config from '../config/assistant.json';

const CHECK_TEMPERATURE = 'Check this temperature, and that it is safe for this food.';
const CHECK_WHOLE =
  'Check that this is one whole cut: not rolled, stuffed or minced. If it is, any temperature is allowed once it is seared all over. If it is not, it needs a safe minimum.';

/**
 * No limit for safe food is taken from a model: a person checks every one it wrote down, and that
 * a food without a limit is what the model says it is.
 */
export function temperatureFlags(
  recipe: Recipe,
  at: string,
  table: FoodSafety | undefined,
): DraftFlag[] {
  return recipe.steps.flatMap(({ id, probes = [] }) =>
    probes.flatMap(({ food, safeMinimum }, index) => {
      const path = `${at}steps/${id}/probes/${index}`;
      const known = food === undefined ? undefined : table?.foods[food];
      if (known?.sear) return [{ path, text: CHECK_WHOLE }];
      return known && safeMinimum === undefined ? [] : [{ path, text: CHECK_TEMPERATURE }];
    }),
  );
}

/** Above this it is an oven or hot oil, not the inside of food. */
const HOTTEST_FOOD = 100;
const TEMPERATURE = /(\d+(?:\.\d+)?)\s*(?:°\s*C?|C|degrees)(?!\w)/gi;
/** Recipes here are in Celsius, so any of these is a mistake worth a look. */
const FAHRENHEIT = /\d\s*(?:°|degrees)?\s*(?:F|fahrenheit)(?!\w)/i;

/** For words where no temperature belongs, because nothing has checked one. */
export const namesTemperature = (words: string): boolean =>
  FAHRENHEIT.test(words) || words.search(TEMPERATURE) >= 0;

/** The app holds a probe to the safety table. It cannot do that for a temperature in a sentence. */
export const writtenTemperatureFlags = ({ steps }: Recipe, at: string): DraftFlag[] =>
  steps
    .filter(({ text, detail = [], endText = '', probes = [] }) => {
      const words = [text, ...detail, endText].join('\n');
      const isUnchecked = (degrees: number) =>
        degrees <= HOTTEST_FOOD && !probes.some(({ target }) => target === degrees);
      return (
        FAHRENHEIT.test(words) ||
        [...words.matchAll(TEMPERATURE)].some(([, degrees]) => isUnchecked(Number(degrees)))
      );
    })
    .map(({ id }) => ({ path: `${at}steps/${id}`, text: CHECK_TEMPERATURE }));

const probedFoods = (recipes: readonly Recipe[]): string[] =>
  recipes
    .flatMap(({ steps }) => steps.flatMap(({ probes = [] }) => probes))
    .flatMap(({ food, target }) => (target === undefined || food === undefined ? [] : [food]));

/**
 * Which foods are in a recipe is the model's own word, and it may leave one out. So unless the
 * recipe says it has no meat or fish, a person is told what was checked and asked about the rest.
 */
export function onlyTheseChecked(
  recipes: readonly Recipe[],
  table: FoodSafety | undefined,
): DraftFlag[] {
  const meatFree = ({ diet = [] }: Recipe) =>
    diet.some((entry) => config.dietsWithoutMeat.includes(entry.trim().toLowerCase()));
  if (recipes.every(meatFree)) return [];
  const labels = [...new Set(probedFoods(recipes))].map((id) => table?.foods[id]?.label ?? id);
  const checked =
    labels.length === 0
      ? 'No step checks how hot any meat or fish has to get.'
      : `The only food whose temperature is checked is: ${labels.join(', ')}.`;
  return [{ path: 'steps', text: `${checked} Look for any other meat or fish in it.` }];
}

/** Foods with a safe minimum that the recipe uses and no step of it checks with a probe. */
export function uncheckedFoods(
  used: readonly string[],
  recipes: readonly Recipe[],
  table: FoodSafety | undefined,
): DraftFlag[] {
  const probed = probedFoods(recipes);
  return [...new Set(used)].flatMap((id) => {
    const { label = id, minimum, holdMinutes } = table?.foods[id] ?? {};
    if (minimum === undefined || probed.includes(id)) return [];
    const held = holdMinutes === undefined ? '' : ` for ${holdMinutes} minutes`;
    const text = `${label}: no step checks the temperature. The middle has to reach ${minimum}°C${held}.`;
    return [{ path: 'steps', text }];
  });
}
