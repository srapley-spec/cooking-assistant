/** The steps of a meal as somebody does them, with what each job is for above its first step. */
import { jobsOf, type Jobbed, type JobOptions } from '@cooking-assistant/core';

type About = Pick<Jobbed, 'recipeId' | 'topic'>;

export interface InJob<S> {
  step: S;
  /** What to spread into its row. */
  heading: { heading?: string };
}

type NameOf<S> = (step: S) => string;

interface InJobsOptions<S> extends JobOptions<S> {
  /** What to call the dish a step is for, or the steps that are for none. */
  nameOf: NameOf<S>;
}

/** What a job is for, out of everything that is listed. A meal all about one thing needs no headings. */
export function headingsFor<S extends About>(steps: readonly S[], nameOf: NameOf<S>) {
  const isOneDish = new Set(steps.map(({ recipeId }) => recipeId)).size < 2;
  const isOneThing = isOneDish && new Set(steps.map(({ topic }) => topic)).size < 2;
  return (first: S): string | null => {
    if (isOneThing) return null;
    if (first.topic === undefined) return nameOf(first);
    return isOneDish ? first.topic : `${nameOf(first)} · ${first.topic}`;
  };
}

export function inJobs<S extends Jobbed>(
  steps: readonly S[],
  { nameOf, ...options }: InJobsOptions<S>,
): InJob<S>[] {
  const headingOf = headingsFor(steps, nameOf);
  return jobsOf(steps, options).flatMap((job) =>
    job.steps.map((step, index) => {
      const heading = index > 0 ? null : headingOf(step);
      return { step, heading: heading === null ? {} : { heading } };
    }),
  );
}
