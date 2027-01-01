/** What a simulated cook has to show about amounts and the order of steps. */
import type { CookStep } from '@cooking-assistant/core';
import { inShownOrder, isOwnPace, written, type Check, type Transcript } from './transcript.ts';

const TOLERANCE = 0.01;
const HALF = 0.5;
const isNear = (one: number, other: number) => Math.abs(one - other) <= TOLERANCE * other;

/**
 * Every amount a step should show, beside what it does show: each ingredient the recipe's step
 * uses that has an amount, whether or not the cook was given it.
 */
function amounts(transcript: Transcript) {
  return transcript.first.steps.flatMap((step) => {
    const { recipe, step: asWrittenStep } = written(transcript, step.id);
    if (!recipe) return [];
    return (asWrittenStep?.uses ?? []).flatMap((id) => {
      const ingredient = recipe.ingredients.find((one) => one.id === id);
      const asWritten = ingredient?.quantity;
      if (!ingredient || asWritten === undefined) return [];
      const { quantity } = step.ingredients?.find((one) => one.id === id) ?? {};
      const unit = ingredient.unit ?? '';
      // What the recipe says never changes with the number of people is held to what is written.
      const serves = ingredient.scales === false ? transcript.meal.eating : recipe.serves;
      const shows = quantity === undefined ? 'no amount' : `${quantity}${unit}`;
      const shown = `${ingredient.item}: ${shows} on "${step.text}", written ${asWritten}${unit}`;
      return [{ quantity, asWritten, isCounted: ingredient.unit === undefined, serves, shown }];
    });
  });
}

export const amountsKept: Check = (transcript) =>
  amounts(transcript)
    .filter(({ quantity, asWritten }) => quantity === undefined || !isNear(quantity, asWritten))
    .map(({ shown }) => shown);

export const amountsFollowEaters: Check = (transcript) =>
  amounts(transcript)
    .filter(({ quantity, asWritten, isCounted, serves }) => {
      if (quantity === undefined) return true;
      const scaled = (asWritten * transcript.meal.eating) / serves;
      const isOddCount = isCounted && !Number.isInteger(quantity / HALF);
      return !isNear(quantity, scaled) || isOddCount;
    })
    .map(({ shown }) => shown);

export const writtenOrder: Check = (transcript) => {
  const planned = inShownOrder(transcript.first).map(({ id }) => id);
  const inRecipe = transcript.recipes.flatMap(({ id, steps }) =>
    steps.map((step) => `${id}/${step.id}`),
  );
  const firstWrong = planned.findIndex((id, index) => id !== inRecipe[index]);
  if (firstWrong < 0) return [];
  return [
    `Step ${firstWrong + 1} is "${planned[firstWrong] ?? ''}" but the recipe has "${inRecipe[firstWrong] ?? ''}" there`,
  ];
};

export const needsFirst: Check = ({ first: { steps } }) =>
  steps.flatMap((step) =>
    steps
      .filter(({ id, end }) => step.after?.includes(id) && end > step.start)
      .map(({ id }) => `"${step.id}" is planned to start before "${id}" ends`),
  );

export const ovenSetting: Check = (transcript) =>
  transcript.first.steps.flatMap((step) => {
    const setting = written(transcript, step.id).step?.setting;
    const carried = step.setting;
    const isCarried =
      carried?.mode === setting?.mode && carried?.temperature === setting?.temperature;
    return setting && !isCarried ? [`"${step.text}" has lost its oven setting`] : [];
  });

export const instructionsCarried: Check = (transcript) =>
  transcript.first.steps.flatMap((step) => {
    const { detail = [], endText } = written(transcript, step.id).step ?? {};
    const lost = detail.filter((line) => !step.method?.includes(line));
    return [
      ...lost.map((line) => `"${step.text}" has lost "${line}"`),
      ...(endText === step.endText
        ? []
        : [`"${step.text}" has lost what its timer says at the end`]),
    ];
  });

/** The largest number of these steps going on at one moment, with the steps. */
function busiest(steps: CookStep[]): CookStep[] {
  const groups = steps.map(({ start }) =>
    steps.filter((other) => other.start <= start && start < other.end),
  );
  return groups.toSorted((a, b) => b.length - a.length)[0] ?? [];
}

export const handsNotDoubled: Check = ({ first, meal }) => {
  // At the cook's own pace nothing done by hand is given a time, so nothing can be doubled.
  if (isOwnPace(first)) return [];
  const atOnce = busiest(first.steps.filter(({ kind }) => kind === 'action'));
  return atOnce.length > meal.cooking
    ? [
        `${atOnce.length} at once with ${meal.cooking} cooking: "${atOnce.map(({ text }) => text).join('", "')}"`,
      ]
    : [];
};
