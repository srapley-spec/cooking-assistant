/** Builds what every screen and assistant sees from what is stored. */
import {
  CONTRACT_VERSION,
  expectedSetting,
  settingMatches,
  statusAmong,
  type AlertState,
  type CookState,
  type CookStep,
  type OvenState,
} from '@cooking-assistant/core';
import timings from '../config/alerts.json';
import live from '../config/live.json';
import type { AlertLog } from './alert-log.ts';
import { cookAlerts, isForeseen } from './cook-alerts.ts';
import { isOpen } from './announcements.ts';
import { OVENS } from './house.ts';
import { probeStates } from './probes.ts';
import type { ReadingStore } from './readings.ts';
import type { LiveRecord } from './record.ts';
import { isAfter, secondsBetween } from './time.ts';

export interface Stores {
  readings: ReadingStore;
  log: AlertLog;
}

/** A home cook that has not heard from the house for a while behaves as away. */
export function isDegraded({ mode, heardAt }: LiveRecord, now: string): boolean {
  return mode === 'home' && secondsBetween(heardAt, now) >= timings.degradedAfterSeconds;
}

function cookSteps(record: LiveRecord, now: string): CookStep[] {
  const changes = new Map(record.changes.map((change) => [change.stepId, change.id]));
  return record.steps
    .map((step) => {
      const marked = record.marks[step.id];
      const changeId = changes.get(step.id);
      return {
        ...step,
        status: statusAmong(step, record, now, live),
        ...(marked && { marked }),
        ...(changeId && { changedBy: 'assistant' as const, changeId }),
      };
    })
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.id.localeCompare(b.id));
}

function ovenState(id: string, steps: CookStep[], readings: ReadingStore): OvenState {
  const reported = readings.oven(id);
  const expected = expectedSetting(steps, id);
  return { id, reported, expected, matches: settingMatches(reported, expected) };
}

function alertStates(record: LiveRecord, { readings, log }: Stores, now: string): AlertState[] {
  return cookAlerts(record, readings)
    .filter((alert) => isForeseen(alert, now))
    .filter((alert) => alert.chaseText !== null || isAfter(alert.at, now) || isOpen(alert, now))
    .map(({ id, text, at }) => ({ id, text, due: at, spokenBy: log.spokenBy(id) }));
}

export function buildState(record: LiveRecord, stores: Stores, now: string): CookState {
  const { readings } = stores;
  const steps = cookSteps(record, now);
  const degraded = isDegraded(record, now);
  const checksOvens = record.mode === 'home' && !degraded;
  return {
    v: CONTRACT_VERSION,
    id: record.id,
    mode: record.mode,
    degraded,
    finished: record.finishedAt !== null,
    now,
    courses: record.courses,
    shiftMinutes: record.shiftMinutes,
    unconfirmed: steps.filter((step) => step.status === 'overdue-unconfirmed').map(({ id }) => id),
    steps,
    probes: probeStates(record, (...args) => readings.curve(...args), now),
    ovens: checksOvens ? OVENS.map((id) => ovenState(id, steps, readings)) : [],
    alerts: alertStates(record, stores, now),
    speaker: { on: record.speakerOn },
    changes: record.changes.map(({ id, stepId, text, at }) => ({ id, stepId, text, at })),
    rules: { overdueAfterMinutes: live.overdueAfterMinutes },
  };
}
