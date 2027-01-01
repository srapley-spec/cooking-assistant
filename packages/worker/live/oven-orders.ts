/**
 * What people ask the ovens to do. The house asks for orders; nothing here calls it. An order is
 * handed out once and lapses, so an oven is never turned on late or twice (D720 to D726).
 */
import type {
  OrderFailure,
  OvenBlock,
  OvenControl,
  OvenOrderState,
  OvenRequest,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import house from '../config/house.json';
import { OVENS } from './house.ts';
import type { LiveRecord } from './record.ts';
import { isAfter, later, SECOND } from './time.ts';

const { modes, temperature, ...within } = house.ovenOrders;

export interface OvenLink {
  at: string;
  /** Only the ovens the house says it can send orders to. */
  ovens: Record<string, OvenBlock | null>;
}

export interface OvenOrder {
  id: string;
  request: OvenRequest;
  at: string;
  takenAt?: string;
  result?: OrderResult;
}

export type OrderResult = { ok: true } | { ok: false; why: OrderFailure };

/** One thing for the house to do. It must not be done after `until`. */
export type HouseOrder = OvenRequest & { id: string; oven: string; until: string };

/** What the house says of one oven when it asks for orders. */
export interface OvenSaid {
  oven: string;
  can: boolean;
  why?: OvenBlock | undefined;
}

const collectBy = ({ at }: OvenOrder) => later(at, within.collectWithinSeconds * SECOND);
const answerBy = (takenAt: string) => later(takenAt, within.answerWithinSeconds * SECOND);

function progress(order: OvenOrder, now: string): Pick<OvenOrderState, 'status' | 'why'> {
  const { result, takenAt } = order;
  if (result) return result.ok ? { status: 'done' } : { status: 'failed', why: result.why };
  if (takenAt) {
    return isAfter(now, answerBy(takenAt))
      ? { status: 'failed', why: 'timeout' }
      : { status: 'sending' };
  }
  return isAfter(now, collectBy(order))
    ? { status: 'failed', why: 'not-collected' }
    : { status: 'sending' };
}

/** What the house can do with each oven, or nothing once it has stopped asking. */
const reach = ({ mode, ovenLink }: LiveRecord, now: string): OvenLink['ovens'] =>
  mode === 'home' &&
  ovenLink &&
  !isAfter(now, later(ovenLink.at, within.askedWithinSeconds * SECOND))
    ? ovenLink.ovens
    : {};

/** Nothing for an oven nobody can set from here, unless something was asked of it in this cook. */
export function ovenControl(
  record: LiveRecord,
  oven: string,
  now: string,
): OvenControl | undefined {
  if (record.mode !== 'home' || !OVENS.includes(oven)) return undefined;
  const order = record.ovenOrders?.[oven];
  const said = reach(record, now)[oven];
  if (said === undefined && !order) return undefined;
  return {
    ...{ modes, temperature },
    // The last order stays in sight when the house goes quiet: the oven may be heating.
    blocked: said === undefined ? 'unreachable' : said,
    order: order ? { ...order.request, id: order.id, at: order.at, ...progress(order, now) } : null,
  };
}

/** Whether any oven can be set, or has been, so that it is shown with nothing else reported. */
export const hasControls = (record: LiveRecord, now: string): boolean =>
  OVENS.some((oven) => ovenControl(record, oven, now) !== undefined);

function check(request: OvenRequest) {
  if (request.do === 'stop') return;
  const { min, max } = temperature;
  if (!modes.includes(request.mode) || request.temperature < min || request.temperature > max) {
    throw new ApiError('invalid', `Choose a listed mode, and from ${min} to ${max} degrees.`);
  }
}

const canSet = (control: OvenControl | undefined) => control?.blocked === null;
const canStop = (control: OvenControl | undefined) =>
  control !== undefined && control.blocked !== 'unreachable';

/**
 * A set may take the place of a set still waiting here. One the house has taken may be under way,
 * and a stop must never be lost, so nothing but a stop goes past those.
 */
function canReplace({ ovenOrders }: LiveRecord, oven: string): boolean {
  const last = ovenOrders?.[oven];
  return last?.request.do === 'set' && last.takenAt === undefined;
}

/** A person's order. Stopping is always let through to an oven that can be reached. */
export function orderOven(
  record: LiveRecord,
  { oven, request }: { oven: string; request: OvenRequest },
  now: string,
): LiveRecord {
  check(request);
  const control = ovenControl(record, oven, now);
  if (request.do === 'stop' ? !canStop(control) : !canSet(control)) {
    throw new ApiError('conflict', 'That oven cannot be set from here now.');
  }
  if (request.do === 'set' && control?.order?.status === 'sending' && !canReplace(record, oven)) {
    throw new ApiError('conflict', 'That oven is still being set.');
  }
  const order = { id: crypto.randomUUID(), request, at: now };
  return { ...record, ovenOrders: { ...record.ovenOrders, [oven]: order } };
}

/** The house is there, and this is what it can do. Names this app does not know are ignored. */
function heardFromOvens(record: LiveRecord, said: OvenSaid[], now: string): LiveRecord {
  const known = said
    .filter(({ oven }) => OVENS.includes(oven))
    .map(({ oven, can, why }) => [oven, can ? null : (why ?? 'unreachable')] as const);
  return { ...record, ovenLink: { at: now, ovens: Object.fromEntries(known) } };
}

/** The next order, a stop before anything else. It is marked as taken, and never given again. */
function takeOrder(
  record: LiveRecord,
  now: string,
): { record: LiveRecord; order: HouseOrder | null } {
  const waiting = Object.entries(record.ovenOrders ?? {})
    .filter(([, order]) => !order.takenAt && !isAfter(now, collectBy(order)))
    .sort(([, a], [, b]) => Number(b.request.do === 'stop') - Number(a.request.do === 'stop'));
  const [next] = waiting;
  if (!next) return { record, order: null };
  const [oven, order] = next;
  return {
    record: {
      ...record,
      ovenOrders: { ...record.ovenOrders, [oven]: { ...order, takenAt: now } },
    },
    order: { ...order.request, id: order.id, oven, until: collectBy(order) },
  };
}

/** What became of an order. The first answer stands. One that has been replaced since is nobody's concern any more. */
export function settleOrder(record: LiveRecord, id: string, result: OrderResult): LiveRecord {
  const found = Object.entries(record.ovenOrders ?? {}).find(
    ([, order]) => order.id === id && order.takenAt && !order.result,
  );
  if (!found) return record;
  const [oven, order] = found;
  return { ...record, ovenOrders: { ...record.ovenOrders, [oven]: { ...order, result } } };
}

/** The house asks. Screens are told only if it can now do something it could not, or the reverse. */
export function answerHouse(before: LiveRecord, said: OvenSaid[], now: string) {
  const taken = takeOrder(heardFromOvens(before, said, now), now);
  const shown = (record: LiveRecord) => JSON.stringify(reach(record, now));
  return { ...taken, isNews: shown(before) !== shown(taken.record) };
}
