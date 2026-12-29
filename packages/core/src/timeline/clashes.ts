import { msToMinutes, toMs } from '../time.ts';
import type { Kitchen } from '../types.ts';
import type { Slot } from './bookings.ts';
import { capacityOf, findEquipment, settingsAgree } from './kitchen.ts';
import { crowds, overlappingPairs } from './overlaps.ts';
import type { AssignedProbe, TimelineStep } from './types.ts';

export type ClashKind =
  | 'equipment-full'
  | 'equipment-setting'
  | 'equipment-unknown'
  | 'equipment-mode'
  | 'gap'
  | 'out-of-order'
  | 'late'
  | 'hold-too-long'
  | 'hold-too-short'
  | 'too-many-hands'
  | 'no-probe-free'
  | 'probe-shared'
  | 'already-passed'
  /** Found only in a running cook. */
  | 'not-seared';

export interface Clash {
  kind: ClashKind;
  /** A warning may be fine. A clash needs a person to decide something. */
  severity: 'clash' | 'warning';
  stepIds: string[];
  equipment?: string;
  /** How far out it is, where that means something. */
  minutes?: number;
  message: string;
}

export interface ClashOptions {
  /** How many people are cooking. */
  cooks?: number | undefined;
  /** If given, steps that should have started before now are reported. */
  now?: string | undefined;
}

/** How many people are cooking when the plan does not say. */
export const DEFAULT_COOKS = 2;

/** As much of a step as checking it needs, so that a live cook can be checked too. */
export type Checkable = Pick<TimelineStep, 'id' | 'kind' | 'text' | 'start' | 'end'> &
  Pick<TimelineStep, 'after' | 'minutes'> &
  Partial<Pick<TimelineStep, 'equipment' | 'setting' | 'maxMinutes' | 'dueBy'>> & {
    probes: readonly Pick<AssignedProbe, 'number'>[];
  };

interface Row extends Slot {
  step: Checkable;
}

interface Scene {
  rows: Row[];
  kitchen: Kitchen;
  cooks: number;
  now: number | undefined;
}

type Finder = (scene: Scene) => Clash[];

const quoted = (rows: readonly Row[]) => rows.map(({ step }) => `“${step.text}”`).join(', ');
const idsOf = (rows: readonly Row[]) => rows.map(({ step }) => step.id);
const spell = (minutes: number) => `${Math.round(minutes)} min`;

function nameOf(kitchen: Kitchen, equipment: string): string {
  return findEquipment(kitchen, equipment)?.label ?? equipment;
}

function byEquipment(rows: readonly Row[]): [string, Row[]][] {
  const names = new Set(rows.flatMap(({ step }) => step.equipment ?? []));
  return [...names].map((name) => [name, rows.filter(({ step }) => step.equipment === name)]);
}

const equipmentFull: Finder = ({ rows, kitchen }) =>
  byEquipment(rows).flatMap(([equipment, users]) =>
    crowds(users, capacityOf(kitchen, equipment)).map((group) => ({
      kind: 'equipment-full',
      severity: 'clash',
      equipment,
      stepIds: idsOf(group),
      message: `${nameOf(kitchen, equipment)} is needed for ${group.length} things at once: ${quoted(group)}`,
    })),
  );

const equipmentSetting: Finder = ({ rows, kitchen }) =>
  byEquipment(rows).flatMap(([equipment, users]) =>
    overlappingPairs(users)
      .filter(([one, other]) => !settingsAgree(one.step.setting, other.step.setting))
      .map((pair) => ({
        kind: 'equipment-setting',
        severity: 'clash',
        equipment,
        stepIds: idsOf(pair),
        message: `${nameOf(kitchen, equipment)} needs two different settings at once: ${quoted(pair)}`,
      })),
  );

const equipmentUnknown: Finder = ({ rows, kitchen }) =>
  kitchen.unlisted === 'assume-one'
    ? []
    : byEquipment(rows)
        .filter(([equipment]) => !findEquipment(kitchen, equipment))
        .map(([equipment, users]) => ({
          kind: 'equipment-unknown',
          severity: 'warning',
          equipment,
          stepIds: idsOf(users),
          message: `“${equipment}” is not in the kitchen list, so this plan assumes there is one`,
        }));

const equipmentMode: Finder = ({ rows, kitchen }) =>
  rows.flatMap((row) => {
    const { equipment, setting } = row.step;
    if (equipment === undefined || setting?.mode === undefined) return [];
    const modes = findEquipment(kitchen, equipment)?.modes;
    if (!modes || modes.includes(setting.mode)) return [];
    return [
      {
        kind: 'equipment-mode',
        severity: 'clash',
        equipment,
        stepIds: idsOf([row]),
        message: `${nameOf(kitchen, equipment)} has no “${setting.mode}” setting: ${quoted([row])}`,
      },
    ];
  });

type Between = (row: Row, next: readonly Row[]) => Clash[];

const dueAt = ({ step }: Row) => (step.dueBy === undefined ? Infinity : toMs(step.dueBy));

/** It ends after it is due, or after something that waits for it has started. */
const tooLate: Between = (row, next) => {
  const { step, end } = row;
  const late = next.filter(({ start }) => start < end);
  const minutes = msToMinutes(end - Math.min(dueAt(row), ...late.map(({ start }) => start)));
  const base = { severity: 'clash', stepIds: idsOf([row, ...late]), minutes } as const;
  if (late.length > 0) {
    const message = `${quoted(late)} starts before ${quoted([row])} is finished`;
    return [{ ...base, kind: 'out-of-order', message }];
  }
  if (end <= dueAt(row)) return [];
  const message = `“${step.text}” finishes ${spell(minutes)} late`;
  return [{ ...base, kind: 'late', message }];
};

/**
 * It ends before what follows it starts, or before it is due if nothing does. A wait that is
 * meant is a hold in the recipe, so any other is reported.
 */
const tooSoon: Between = (row, next) => {
  const { step, end } = row;
  const starts = next.map(({ start }) => start);
  const needed = starts.length > 0 ? Math.min(...starts) : dueAt(row);
  if (needed === Infinity || needed <= end) return [];
  const minutes = msToMinutes(needed - end);
  const severity = step.kind === 'action' ? 'warning' : 'clash';
  const message = `“${step.text}” finishes ${spell(minutes)} before it is needed`;
  return [{ kind: 'gap', severity, stepIds: [step.id], minutes, message }];
};

/** Compares when each step ends with when the first thing after it needs it to. */
const between: Finder = ({ rows }) =>
  rows.flatMap((row) => {
    const next = rows.filter((other) => other.step.after.includes(row.step.id));
    const late = tooLate(row, next);
    return late.length > 0 ? late : tooSoon(row, next);
  });

const holds: Finder = ({ rows }) =>
  rows.flatMap((row): Clash[] => {
    const { kind, id, minutes: planned, maxMinutes = Infinity } = row.step;
    if (kind !== 'hold') return [];
    const lasts = msToMinutes(row.end - row.start);
    const base = { severity: 'clash' as const, stepIds: [id] };
    if (lasts > maxMinutes) {
      const minutes = lasts - maxMinutes;
      const message = `${quoted([row])} lasts ${spell(minutes)} longer than it can`;
      return [{ ...base, kind: 'hold-too-long', minutes, message }];
    }
    if (lasts >= planned.min) return [];
    const minutes = planned.min - lasts;
    const message = `${quoted([row])} is ${spell(minutes)} shorter than it should be`;
    return [{ ...base, kind: 'hold-too-short', minutes, message }];
  });

const tooManyHands: Finder = ({ rows, cooks }) =>
  crowds(
    rows.filter(({ step }) => step.kind === 'action'),
    cooks,
  ).map((group) => ({
    kind: 'too-many-hands',
    severity: 'warning',
    stepIds: idsOf(group),
    message: `${group.length} things to do at once, with ${cooks} cooking: ${quoted(group)}`,
  }));

const noProbeFree: Finder = ({ rows, kitchen }) =>
  rows
    .filter(({ step }) => step.probes.some(({ number }) => number === null))
    .map((row) => ({
      kind: 'no-probe-free',
      severity: 'clash',
      stepIds: idsOf([row]),
      message: `${quoted([row])} needs a probe, and all ${kitchen.probes} are in use`,
    }));

/** Moving steps keeps their probe numbers, so two can come to need the same one. */
const probeShared: Finder = ({ rows }) =>
  overlappingPairs(rows).flatMap((pair) => {
    const [one, other] = pair.map(({ step }) => step.probes.flatMap(({ number }) => number ?? []));
    const shared = one?.filter((number) => other?.includes(number)) ?? [];
    return shared.map((number) => ({
      kind: 'probe-shared',
      severity: 'clash',
      stepIds: idsOf(pair),
      message: `Probe ${number} is needed in two places at once: ${quoted(pair)}`,
    }));
  });

const alreadyPassed: Finder = ({ rows, now }) => {
  const passed = rows.filter(({ start }) => now !== undefined && start < now);
  const [first] = passed;
  if (!first || now === undefined) return [];
  const minutes = msToMinutes(now - first.start);
  const message = `This plan should have started ${spell(minutes)} ago, with ${quoted([first])}`;
  return [{ kind: 'already-passed', severity: 'clash', stepIds: idsOf(passed), minutes, message }];
};

const FINDERS: readonly Finder[] = [
  alreadyPassed,
  equipmentFull,
  equipmentSetting,
  equipmentMode,
  equipmentUnknown,
  between,
  holds,
  noProbeFree,
  probeShared,
  tooManyHands,
];

/** Everything about a timeline that does not work, or might not. It changes nothing. */
export function findClashes(
  steps: readonly Checkable[],
  kitchen: Kitchen,
  { cooks = DEFAULT_COOKS, now }: ClashOptions = {},
): Clash[] {
  const rows = steps.map((step) => ({ step, start: toMs(step.start), end: toMs(step.end) }));
  const scene = { rows, kitchen, cooks, now: now === undefined ? undefined : toMs(now) };
  return FINDERS.flatMap((find) => find(scene));
}
