/** Where the probes of a step are, and since when. */
import { toMs } from '../time.ts';
import type { LiveStep, Marks, ProbePlace, StepProbe } from './types.ts';

type Probed = Pick<LiveStep, 'probes' | 'places'>;

/** Everywhere a step is to be measured. A cook begun before places were kept has only its probes. */
export const placesOf = ({ places, probes = [] }: Probed): ProbePlace[] =>
  places ?? probes.map(({ label, target, hold }) => ({ label, target, ...(hold && { hold }) }));

type Started = Pick<LiveStep, 'start'>;

const later = (start: string, at: string | undefined): string =>
  at !== undefined && toMs(at) > toMs(start) ? at : start;

/** When a step took a probe from whatever had it before. */
export const takenAt = ({ start }: Started, { since }: Pick<StepProbe, 'since'>): string =>
  later(start, since);

/** When what a probe reads begins to count for a step. */
export const measuredFrom = (
  { start }: Started,
  { since, countsFrom }: Pick<StepProbe, 'since' | 'countsFrom'>,
): string => later(start, countsFrom ?? since);

/** The parts a person emptied, where the step is over only once every part is ready. */
export const emptiedPlaces = ({
  allProbes,
  places = [],
}: Pick<LiveStep, 'allProbes' | 'places'>): ProbePlace[] =>
  allProbes ? places.filter(({ emptied }) => emptied) : [];

/** Whether a step still needs its probes: nobody has marked it, and they have not reached target. */
export const isStillMeasured = (
  { id, reachedAt }: Pick<LiveStep, 'id' | 'reachedAt'>,
  marks: Marks,
): boolean => !marks[id] && reachedAt === undefined;
