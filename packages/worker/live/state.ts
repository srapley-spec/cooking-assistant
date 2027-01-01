/** Builds what every screen and assistant sees from what is stored. */
import {
  CONTRACT_VERSION,
  expectedSetting,
  inTimeOrder,
  settingMatches,
  statusAmong,
  type AlertState,
  type CookState,
  type CookStep,
  type OvenState,
  type ProbeState,
  type SpareProbe,
} from '@cooking-assistant/core';
import timings from '../config/alerts.json';
import live from '../config/live.json';
import wording from '../config/wording.json';
import type { AlertLog } from './alert-log.ts';
import { probeNumbers } from './assign-probes.ts';
import { cookAlerts, isForeseen } from './cook-alerts.ts';
import { isOpen } from './announcements.ts';
import { OVENS } from './house.ts';
import { isOwnPace, plannedOrder, statusRule } from './pace.ts';
import { hasControls, ovenControl } from './oven-orders.ts';
import { probeStates } from './probes.ts';
import type { ReadingStore } from './readings.ts';
import type { LiveRecord } from './record.ts';
import type { RunningCook } from './running.ts';
import { soonerMinutes } from './sooner.ts';
import { isAfter, later, SECOND, secondsBetween } from './time.ts';

export interface Stores {
  readings: ReadingStore;
  log: AlertLog;
}

/** A home cook that has not heard from the house for a while behaves as away. */
export function isDegraded({ mode, heardAt }: LiveRecord, now: string): boolean {
  return mode === 'home' && secondsBetween(heardAt, now) >= timings.degradedAfterSeconds;
}

function cookSteps(cook: RunningCook, now: string): CookStep[] {
  const { record, times, steps } = cook;
  const changes = new Map(record.changes.map((change) => [change.stepId, change.id]));
  const rule = statusRule(record);
  const all = steps.map((step): CookStep => {
    const marked = record.marks[step.id];
    const changeId = changes.get(step.id);
    return {
      ...step,
      status: statusAmong(step, cook, now, rule),
      estimated: times.estimated.has(step.id),
      ...(marked && { marked }),
      ...(changeId && { changedBy: 'assistant' as const, changeId }),
    };
  });
  // At the cook's own pace a step keeps its place, so that nothing moves under a finger.
  return isOwnPace(record) ? plannedOrder(all, record) : inTimeOrder(all);
}

function ovenState(
  id: string,
  record: LiveRecord,
  { steps, readings, now }: { steps: CookStep[]; readings: ReadingStore; now: string },
): OvenState {
  const control = ovenControl(record, id, now);
  const reported = readings.oven(id, later(now, -live.staleOvenAfterSeconds * SECOND));
  const expected = expectedSetting(steps, id);
  return {
    ...{ id, reported, expected },
    matches: settingMatches(reported, expected),
    ...(control && { control }),
  };
}

/** Every probe the cook has no use for yet, with what it reads if it has just said so. */
function spareProbes(
  record: LiveRecord,
  { used, readings, now }: { used: ProbeState[]; readings: ReadingStore; now: string },
): SpareProbe[] {
  const since = later(now, -live.staleProbeAfterSeconds * SECOND);
  return probeNumbers(record)
    .filter((number) => !used.some((probe) => probe.number === number))
    .map((number) => ({ number, value: readings.curve(number, since).at(-1)?.value ?? null }));
}

function alertStates(cook: RunningCook, { readings, log }: Stores, now: string): AlertState[] {
  return cookAlerts(cook, readings)
    .filter((alert) => isForeseen(alert, now))
    .filter((alert) => alert.chaseText !== null || isAfter(alert.at, now) || isOpen(alert, now))
    .map(({ id, text, at, stepIds }) => ({
      ...{ id, text, stepIds, due: at },
      spokenBy: log.spokenBy(id),
    }));
}

export function buildState(cook: RunningCook, stores: Stores, now: string): CookState {
  const { readings } = stores;
  const { record, times } = cook;
  const steps = cookSteps(cook, now);
  const degraded = isDegraded(record, now);
  const probes = probeStates(cook, readings, now);
  // With nothing to be ready together with, nothing is late and nothing clashes.
  const byClock = !isOwnPace(record);
  const sooner = byClock ? soonerMinutes(cook, { steps, probes, now }) : 0;
  // An oven can be set, or have been, while the house reports nothing.
  const checksOvens = record.mode === 'home' && (!degraded || hasControls(record, now));
  return {
    v: CONTRACT_VERSION,
    id: record.id,
    mode: record.mode,
    degraded,
    finished: record.finishedAt !== null,
    prepOnly: record.prepOnly,
    now,
    courses: record.courses,
    shiftMinutes: record.shiftMinutes,
    behindMinutes: byClock ? times.behindMinutes : 0,
    ...(sooner > 0 && { soonerMinutes: sooner }),
    problems: byClock ? times.problems : [],
    unconfirmed: steps.filter((step) => step.status === 'overdue-unconfirmed').map(({ id }) => id),
    steps,
    probes,
    spareProbes: spareProbes(record, { used: probes, readings, now }),
    foodKinds: record.foodKinds ?? [],
    ovens: checksOvens ? OVENS.map((id) => ovenState(id, record, { steps, readings, now })) : [],
    alerts: alertStates(cook, stores, now),
    speaker: { on: record.speakerOn },
    changes: record.changes.map(({ id, stepId, text, at }) => ({ id, stepId, text, at })),
    rules: {
      ...statusRule(record),
      hotHolding: record.hotHolding && { minimum: record.hotHolding.minimum },
      alerts: { title: wording.alertTitle, mergeWindowSeconds: timings.mergeWindowSeconds },
    },
  };
}
