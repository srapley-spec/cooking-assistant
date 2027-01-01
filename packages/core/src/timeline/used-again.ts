import type { PlannedStep } from './types.ts';

/** The dish or part a step is in: everything in its id but its own name. */
const placeOf = ({ id }: PlannedStep): string => id.slice(0, id.lastIndexOf('/'));

/**
 * Marks an ingredient that an earlier step of the same dish took the same amount of, for the same
 * people. A list can then say each amount once, where the food is first wanted. Give it the steps
 * in the order they are done.
 */
export function usedAgain(): <S extends PlannedStep>(step: S) => S {
  const seen = new Set<string>();
  return (step) => {
    if (!step.ingredients) return step;
    const people = step.options.map(({ choiceId, optionId }) => [choiceId, optionId]);
    const ingredients = step.ingredients.map((one) => {
      // A share is that step's own, however much an earlier step took.
      if (one.part) return one;
      const key = JSON.stringify([placeOf(step), one.id, one.quantity, people]);
      if (seen.has(key)) return { ...one, again: true as const };
      seen.add(key);
      return one;
    });
    return { ...step, ingredients };
  };
}
