/** The steps of a meal as somebody does them, with what each job is for above its first step. */
import { jobsOf, type Jobbed, type JobOptions } from '@cooking-assistant/core';

export interface InJob<S> {
  step: S;
  /** What to spread into its row. */
  heading: { heading?: string };
}

interface InJobsOptions<S> extends JobOptions<S> {
  /** What to call the dish a step is for, or the steps that are for none. */
  nameOf: (step: S) => string;
}

/** A meal that is all about one thing needs no headings. */
export function inJobs<S extends Jobbed>(
  steps: readonly S[],
  { nameOf, ...options }: InJobsOptions<S>,
): InJob<S>[] {
  const isOneDish = new Set(steps.map(({ recipeId }) => recipeId)).size < 2;
  const isOneThing = isOneDish && new Set(steps.map(({ topic }) => topic)).size < 2;
  const headingOf = (first: S) => {
    if (first.topic === undefined) return nameOf(first);
    return isOneDish ? first.topic : `${nameOf(first)} · ${first.topic}`;
  };
  return jobsOf(steps, options).flatMap((job) =>
    job.steps.map((step, index) => ({
      step,
      heading: index > 0 || isOneThing ? {} : { heading: headingOf(step) },
    })),
  );
}
