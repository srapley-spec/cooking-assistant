/** What a person has to check about the temperatures in a recipe a model wrote down. */
import type { DraftFlag, FoodSafety, Recipe } from '@cooking-assistant/core';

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

/** The app holds a probe to the safety table. It cannot do that for a temperature in a sentence. */
export const writtenTemperatureFlags = ({ steps }: Recipe, at: string): DraftFlag[] =>
  steps
    .filter(({ text, detail = [], endText = '', probes = [] }) =>
      [...[text, ...detail, endText].join('\n').matchAll(TEMPERATURE)]
        .map(([, degrees]) => Number(degrees))
        .some((degrees) => degrees <= HOTTEST_FOOD && !probes.some((p) => p.target === degrees)),
    )
    .map(({ id }) => ({ path: `${at}steps/${id}`, text: CHECK_TEMPERATURE }));

/** Foods with a safe minimum that the recipe uses and no step of it checks with a probe. */
export function uncheckedFoods(
  used: readonly string[],
  recipes: readonly Recipe[],
  table: FoodSafety | undefined,
): DraftFlag[] {
  const probed = recipes
    .flatMap(({ steps }) => steps.flatMap(({ probes = [] }) => probes))
    .flatMap(({ food, target }) => (target === undefined ? [] : [food]));
  return [...new Set(used)].flatMap((id) => {
    const { label = id, minimum, holdMinutes } = table?.foods[id] ?? {};
    if (minimum === undefined || probed.includes(id)) return [];
    const held = holdMinutes === undefined ? '' : ` for ${holdMinutes} minutes`;
    const text = `${label}: no step checks the temperature. The middle has to reach ${minimum}°C${held}.`;
    return [{ path: 'steps', text }];
  });
}
