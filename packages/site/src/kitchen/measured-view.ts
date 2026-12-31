/** What a piece of equipment did at earlier meals, in words. */
import type { Measured } from '@cooking-assistant/core';
import { formatMinutes, formatSetting, formatTemperature } from '../format/measures.ts';
import { formatShortDay } from '../format/time.ts';

export interface MeasuredRow {
  title: string;
  detail: string;
}

const probed = ({ place, from, to }: Measured['probes'][number]): string =>
  `${place}: ${formatTemperature(from)} to ${formatTemperature(to)}`;

const toRow = (one: Measured): MeasuredRow => ({
  title: `${one.recipe}, ${formatShortDay(one.date)}`,
  detail: [
    formatSetting(one.setting),
    one.heaviest && `${Number(one.heaviest.kilograms.toFixed(2))}kg ${one.heaviest.item}`,
    `Took ${formatMinutes(one.minutes)}, planned ${formatMinutes(one.plannedMinutes)}`,
    ...one.probes.map(probed),
    one.startedBy === 'plan' && 'Start taken from the plan, so it is rough',
    one.endedBy === 'person' && 'End timed by a tap, so it is rough',
  ]
    .filter(Boolean)
    .join(' · '),
});

/** For this piece and whatever it stands in for. Newest first, as it came. */
export const measuredFor = (all: Measured[], names: string[]): MeasuredRow[] =>
  all.filter(({ equipment }) => names.includes(equipment)).map(toRow);
