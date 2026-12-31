import type { Plan } from '@cooking-assistant/core';

/** The day it is, such as `2031-01-05`. */
export const today = (): string => new Date().toISOString().slice(0, 'YYYY-MM-DD'.length);

/** Whether any of a meal is still to be eaten. */
export const isAhead = ({ courses }: Plan): boolean =>
  courses.some(({ serveAt }) => Date.parse(serveAt) > Date.now());
