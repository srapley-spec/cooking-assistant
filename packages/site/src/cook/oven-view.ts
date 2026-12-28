import type { OvenState } from '@cooking-assistant/core';
import type { OvenLineView } from '../components/oven-line.tsx';
import type { Flag } from '../components/status-flag.tsx';
import { formatSetting } from '../format/measures.ts';
import { readable } from '../format/words.ts';

const MATCHES: Flag = { tone: 'done', text: 'As the step needs' };
const DIFFERS: Flag = { tone: 'unconfirmed', text: 'Not what the step needs' };

function reportedText(reported: OvenState['reported']): string {
  if (!reported) return 'Not reporting';
  return reported.on ? formatSetting(reported) || 'On' : 'Off';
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
