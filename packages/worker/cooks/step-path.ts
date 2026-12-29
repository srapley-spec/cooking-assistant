/** The recipes a step of a cook is in, the dish first: `dish/part/step` is in both. */
export const recipesTo = (step: string): string[] => step.split('/').slice(0, -1);
