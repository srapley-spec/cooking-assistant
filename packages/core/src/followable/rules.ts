/** What a recipe has to say for a cook to follow it with no questions. One rule each. */
import lists from '../data/followable.json' with { type: 'json' };
import type { Problem } from '../problem.ts';
import { findEquipment } from '../timeline/kitchen.ts';
import type { Kitchen, Recipe, Step } from '../types.ts';
import { hasAmount, hasAny, saidBy } from './words.ts';

export type Rule = (recipe: Recipe, kitchen: Kitchen) => Problem[];

const eachStep = (
  { steps }: Recipe,
  wrong: (step: Step, index: number) => string | false | undefined,
): Problem[] =>
  steps.flatMap((step, index) => {
    const message = wrong(step, index);
    return message ? [{ path: `steps/${step.id}`, message }] : [];
  });

const lengthOf = ({ minutes }: Step): number =>
  typeof minutes === 'number' ? minutes : (minutes?.min ?? 0);

const isWarmingUp = ({ text }: Step) => hasAny(text, lists.warmUpWords);

/** "Two thirds of the chocolate" leaves the cook to work it out, or to put it all in. */
const shareAsAmount: Rule = (recipe) =>
  eachStep(
    recipe,
    (step) =>
      hasAny(step.text, lists.shareWords) &&
      !hasAmount(step.text, lists.units) &&
      'Gives a share of an ingredient in words. Say the amount, such as 100g.',
  );

const ovenSetting: Rule = (recipe, kitchen) =>
  eachStep(recipe, ({ equipment, setting }) => {
    const modes = equipment && findEquipment(kitchen, equipment)?.modes;
    const isSet = setting?.mode !== undefined && setting.temperature !== undefined;
    return modes && !isSet && 'Uses an oven without saying its mode and its temperature.';
  });

const timerSaysEnd: Rule = (recipe) =>
  eachStep(
    recipe,
    ({ kind, endText }) =>
      kind !== 'action' && !endText && 'Has a timer that does not say what to do when it ends.',
  );

const doneSign: Rule = (recipe) =>
  eachStep(recipe, (step) => {
    const isLongCook = step.kind === 'fixed' && lengthOf(step) >= lists.doneSign.fromMinutes;
    const isAsked = isLongCook && step.equipment !== undefined && !isWarmingUp(step);
    return (
      isAsked &&
      !hasAny(saidBy(step), lists.doneSign.words) &&
      'Does not say how to tell it is done.'
    );
  });

const firstLook: Rule = (recipe) =>
  eachStep(recipe, (step) => {
    const isLongInOven = step.setting !== undefined && !isWarmingUp(step) && step.kind === 'fixed';
    const isAsked = isLongInOven && lengthOf(step) >= lists.firstLook.fromMinutes;
    const says = (step.detail ?? []).some(
      (line) => hasAny(line, lists.firstLook.words) && /\d+ minutes/.test(line),
    );
    return isAsked && !says && 'Does not say after how many minutes to look at it first.';
  });

const everyIngredientUsed: Rule = ({ ingredients, steps }) => {
  const used = new Set(steps.flatMap(({ uses = [] }) => uses));
  return ingredients
    .filter(({ id, optional }) => !optional && !used.has(id))
    .map(({ id }) => ({ path: `ingredients/${id}`, message: 'No step says it uses this.' }));
};

/** The steps that wait for this one, straight after it or through others. */
function following(recipe: Recipe, index: number): Step[] {
  const reached = new Set([recipe.steps[index]?.id]);
  return recipe.steps.slice(index + 1).filter((step, offset) => {
    const previous = recipe.steps[index + offset]?.id;
    const waitsFor = step.after ?? (previous === undefined ? [] : [previous]);
    const follows = waitsFor.some((id) => reached.has(id));
    if (follows) reached.add(step.id);
    return follows;
  });
}

const restAfterProbe: Rule = (recipe) =>
  eachStep(recipe, (step, index) => {
    const isRested = following(recipe, index).some(({ kind }) => kind === 'hold');
    return (
      step.kind === 'probe' && !isRested && 'Is cooked to a temperature with no rest after it.'
    );
  });

const { forBabies } = lists;
const isForBaby = ({ typeOfMeal = [] }: Recipe) =>
  typeOfMeal.some((type) => forBabies.typesOfMeal.includes(type));
const because = ({ why, source }: { why: string; source: string }) => `${why} (${source})`;

const nothingAddedForBaby: Rule = (recipe) =>
  isForBaby(recipe)
    ? recipe.ingredients.flatMap(({ id, item }) =>
        forBabies.avoid
          .filter(({ words, unless }) => hasAny(item, words) && !hasAny(item, unless))
          .map((avoid) => ({
            path: `ingredients/${id}`,
            message: `"${item}" is in a meal for a baby: ${because(avoid)}.`,
          })),
      )
    : [];

const saysForBaby =
  (what: { words: string[]; why: string; source: string }, message: string): Rule =>
  (recipe) =>
    !isForBaby(recipe) || recipe.steps.some((step) => hasAny(saidBy(step), what.words))
      ? []
      : [{ path: 'steps', message: `${message}: ${because(what)}.` }];

/** Every rule, by the name it is reported under. */
export const rules: Record<string, Rule> = {
  'share-as-amount': shareAsAmount,
  'oven-setting': ovenSetting,
  'timer-says-end': timerSaysEnd,
  'done-sign': doneSign,
  'first-look': firstLook,
  'every-ingredient-used': everyIngredientUsed,
  'rest-after-probe': restAfterProbe,
  'baby-nothing-added': nothingAddedForBaby,
  'baby-cooled': saysForBaby(forBabies.cool, 'No step cools it before it is eaten'),
  'baby-kept': saysForBaby(forBabies.keep, 'No step says how to keep the rest'),
};
