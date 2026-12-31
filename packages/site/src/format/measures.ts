import type { Minutes, Setting } from '@cooking-assistant/core';

const MINUTES_IN_HOUR = 60;

function length(exact: number): string {
  const minutes = Math.round(exact);
  const hours = Math.floor(minutes / MINUTES_IN_HOUR);
  const rest = minutes % MINUTES_IN_HOUR;
  return [hours > 0 && `${hours} hr`, (rest > 0 || hours === 0) && `${rest} min`]
    .filter(Boolean)
    .join(' ');
}

/** A range keeps both ends, because the planner's midpoint is not what the recipe says. */
export const formatMinutes = (minutes: Minutes): string =>
  typeof minutes === 'number'
    ? length(minutes)
    : `${length(minutes.min)} to ${length(minutes.max)}`;

export const formatTemperature = (celsius: number): string => `${celsius}°C`;

/** How hot, and in which mode, without anything else there is to say about it. */
export const formatHeat = ({ mode, temperature }: Setting): string =>
  formatSetting({
    ...(mode !== undefined && { mode }),
    ...(temperature !== undefined && { temperature }),
  });

export const formatSetting = ({ mode, temperature, note }: Setting): string =>
  [temperature === undefined ? undefined : formatTemperature(temperature), mode, note]
    .filter(Boolean)
    .join(' ');
