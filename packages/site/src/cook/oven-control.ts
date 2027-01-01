/** What the screen says about setting an oven from here, and what it starts from. */
import type {
  OrderFailure,
  OvenBlock,
  OvenControl,
  OvenOrderState,
  OvenRequest,
  OvenState,
  Setting,
} from '@cooking-assistant/core';
import type { Option } from '../components/choices.tsx';
import type { Flag } from '../components/status-flag.tsx';
import { formatHeat, formatTemperature } from '../format/measures.ts';
import { parseNumber } from '../format/parse.ts';
import { formatClock } from '../format/time.ts';
import { readable } from '../format/words.ts';

export interface OvenControlView {
  /** In the middle of a sentence: "small oven". */
  name: string;
  /** What became of the last order. */
  order: Flag | null;
  /** Why it cannot be set now. */
  blocked: string | null;
  canStop: boolean;
  modes: Option[];
  temperature: { min: number; max: number };
  /** What a step under way needs, in this oven or else in the other. */
  start: { mode: string; temperature: string };
}

const BLOCKS: Record<OvenBlock, string> = {
  unreachable: 'It cannot be reached from home. Set it by hand.',
  'remote-off': 'Turn on remote start at the oven first.',
  busy: 'Its door is open, or it is being used.',
};

const FAILURES: Record<OrderFailure, string> = {
  ...{ unreachable: 'Not sent: the oven cannot be reached. Set it by hand.' },
  ...{ 'remote-off': 'Not done: remote start is off at the oven.' },
  ...{ busy: 'Not done: its door was open, or it was being used.' },
  ...{ refused: 'The oven did not accept that. Check it.' },
  ...{ timeout: 'The oven has not confirmed that. Go and check it.' },
  ...{ 'not-collected': 'Not sent: home did not answer. Set it by hand.' },
};

const asked = (order: OvenRequest) => (order.do === 'stop' ? 'Stop' : formatHeat(order));

function orderFlag(order: OvenOrderState): Flag {
  const { status, why = 'timeout', at } = order;
  if (status === 'sending') return { tone: 'neutral', text: `Sending: ${asked(order)}` };
  if (status === 'failed') {
    return { tone: 'unconfirmed', text: `${asked(order)}, ${formatClock(at)}. ${FAILURES[why]}` };
  }
  const did = order.do === 'stop' ? 'Stopped from here' : `Set to ${formatHeat(order)} from here`;
  return { tone: 'done', text: `${did} at ${formatClock(at)}` };
}

function startFrom({ modes }: OvenControl, needed: Setting | undefined) {
  const { mode, temperature } = needed ?? {};
  return {
    mode: mode !== undefined && modes.includes(mode) ? mode : '',
    temperature: temperature === undefined ? '' : String(temperature),
  };
}

export function toOvenControls(ovens: OvenState[]): Record<string, OvenControlView> {
  const neededElsewhere = ovens.find(({ expected }) => expected)?.expected;
  const views = ovens.flatMap(({ id, control, expected }) => {
    if (!control) return [];
    const { order, blocked, modes, temperature } = control;
    const view: OvenControlView = {
      name: readable(id).toLowerCase(),
      order: order && orderFlag(order),
      blocked: blocked && BLOCKS[blocked],
      canStop: blocked !== 'unreachable',
      modes: [
        { id: '', label: 'Choose' },
        ...modes.map((mode) => ({ id: mode, label: readable(mode) })),
      ],
      temperature,
      start: startFrom(control, expected ?? neededElsewhere ?? undefined),
    };
    return [[id, view] as const];
  });
  return Object.fromEntries(views);
}

/** What to send, or null while something is missing or out of range. */
export function settingToSend(
  { temperature: { min, max } }: OvenControlView,
  typed: OvenControlView['start'],
): (OvenRequest & { do: 'set' }) | null {
  const temperature = parseNumber(typed.temperature);
  if (typed.mode === '' || temperature === null || !Number.isInteger(temperature)) return null;
  if (temperature < min || temperature > max) return null;
  return { do: 'set', mode: typed.mode, temperature };
}

export const rangeText = ({ temperature: { min, max } }: OvenControlView): string =>
  `From ${formatTemperature(min)} to ${formatTemperature(max)}.`;
