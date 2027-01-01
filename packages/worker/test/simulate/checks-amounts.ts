/** What a simulated cook has to show about amounts and the order of steps. */
import type { CookStep } from '@cooking-assistant/core';
import { written, type Check, type Transcript } from './transcript.ts';

const TOLERANCE = 0.01;
const HALF = 0.5;
const isNear = (one: number, other: number) => Math.abs(one - other) <= TOLERANCE * other;

/** Every amount a step shows, beside the amount its recipe gives for the whole dish. */
function amounts(transcript: Transcript) {
  return transcript.first.steps.flatMap((step) =>
    (step.ingredients ?? []).flatMap(({ id, item, quantity, unit }) => {
      const { recipe } = written(transcript, step.id);
      const ingredient = recipe?.ingredients.find((one) => one.id === id);
      const asWritten = ingredient?.quantity;
      if (quantity === undefined || asWritten === undefined || !recipe) return [];
      // What the recipe says never changes with the number of people is held to what is written.
      const serves = ingredient?.scales === false ? transcript.meal.eating : recipe.serves;
      const shown = `${item}: ${quantity}${unit ?? ''} on "${step.text}", written ${asWritten}${unit ?? ''}`;
      return [{ quantity, asWritten, unit, serves, shown }];
    }),
  );
}

export const amountsKept: Check = (transcript) =>
  amounts(transcript)
    .filter(({ quantity, asWritten }) => !isNear(quantity, asWritten))
    .map(({ shown }) => shown);

export const amountsFollowEaters: Check = (transcript) =>
  amounts(transcript)
    .filter(({ quantity, asWritten, unit, serves }) => {
      const scaled = (asWritten * transcript.meal.eating) / serves;
      const isOddCount = unit === undefined && !Number.isInteger(quantity / HALF);
      return !isNear(quantity, scaled) || isOddCount;
    })
    .map(({ shown }) => shown);

const byStart = (a: CookStep, b: CookStep) => a.start.localeCompare(b.start);

export const writtenOrder: Check = (transcript) => {
  const planned = transcript.first.steps.toSorted(byStart).map(({ id }) => id);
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
