import type { Plan } from '@cooking-assistant/core';

/** Whether any of a meal is still to be eaten. */
export const isAhead = ({ courses }: Plan): boolean =>
  courses.some(({ serveAt }) => Date.parse(serveAt) > Date.now());
