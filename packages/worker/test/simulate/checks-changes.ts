/** What a simulated cook has to show when the cook changes the cook: a timer added, a step skipped. */
import type { Check, Moment } from './transcript.ts';

const MINUTE = 60_000;

const minutesBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / MINUTE;

export const addedTimerRings: Check = ({ meal, added, moments }) => {
  const wanted = meal.addsTimer;
  if (!wanted) return [];
  if (!added) return ['The timer could not be added'];
  const at = moments.find(({ minute }) => minute === added.minute);
  const timer = at?.state.steps.find(({ id }) => id === added.id);
  if (!at || !timer) return ['The timer was added and is not among the steps'];
  const runs = minutesBetween(at.state.now, timer.end);
  const length = runs === wanted.minutes ? [] : [`It runs ${runs} minutes, not ${wanted.minutes}`];
  const told = moments.filter(({ sounded }) =>
    sounded.some(({ stepIds }) => stepIds.includes(added.id)),
  );
  const ends = added.minute + wanted.minutes;
  const minutes = told.map(({ minute }) => minute);
  const ringing =
    minutes.length === 1 && minutes[0] === ends
      ? []
      : [`It ends in minute ${ends}, and the cook was told in: ${minutes.join(', ') || 'none'}`];
  return [...length, ...ringing];
};

const warnsOf = (id: string, { state }: Moment): boolean =>
  state.problems.some(({ kind, stepIds }) => kind === 'not-seared' && stepIds[0] === id);

/** What was wrong about the warning for one skipped step. */
function searWarning(id: string, moments: Moment[]): string[] {
  const from = moments.findIndex(({ skipped }) => skipped.includes(id));
  if (from < 0) return [`"${id}" was never skipped`];
  const seared = moments.findIndex(({ marked }, index) => index > from && marked.includes(id));
  if (seared < 0) return [`"${id}" was skipped and never seared after`];
  const silent = moments.slice(from, seared).filter((moment) => !warnsOf(id, moment));
  const still = moments.slice(seared).filter((moment) => warnsOf(id, moment));
  return [
    ...silent.map(({ minute }) => `Minute ${minute}: "${id}" was skipped and nothing said so`),
    ...still.map(({ minute }) => `Minute ${minute}: it still warned, after "${id}" was seared`),
  ];
}

export const skippedSearWarned: Check = ({ meal, moments }) =>
  (meal.skips ?? []).flatMap((id) => searWarning(id, moments));
