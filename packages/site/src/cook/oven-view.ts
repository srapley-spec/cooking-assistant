import type { OvenState } from '@cooking-assistant/core';
import type { OvenLineView } from '../components/oven-line.tsx';
import type { Flag } from '../components/status-flag.tsx';
import { formatSetting, formatTemperature } from '../format/measures.ts';
import { readable } from '../format/words.ts';

const MATCHES: Flag = { tone: 'done', text: 'As the step needs' };
const DIFFERS: Flag = { tone: 'unconfirmed', text: 'Not what the step needs' };

function reportedText(reported: OvenState['reported']): string {
  if (!reported) return 'Not reporting';
  const { on, measured } = reported;
  const doing = on ? readable(formatSetting(reported) || 'on') : 'Off';
  return measured === undefined ? doing : `${doing}, ${formatTemperature(measured)} inside now`;
}

export function toOvenLine({ id, reported, expected, matches }: OvenState): OvenLineView {
  const needs = expected && matches !== true ? `The step needs ${formatSetting(expected)}` : null;
  return {
    id,
    name: readable(id),
    reported: reportedText(reported),
    wanted: needs,
    flag: matches === null ? null : matches ? MATCHES : DIFFERS,
  };
}
