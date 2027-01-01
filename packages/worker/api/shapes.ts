/** What each request may contain. Shared with the assistant's tools, so a rule is written once. */
import { FACES } from '@cooking-assistant/core';
import * as z from 'zod';
import limits from '../config/limits.json';
import people from '../config/sign-in.json';

const time = z.iso.datetime({ offset: true });
export const text = z.string().trim().min(1).max(limits.maxTextLength);
const minutes = z.number().positive().max(limits.maxTimerMinutes);

/** Who can be said to use a device, the shared ones last. */
export const PEOPLE = [...people.people, people.shared];
export const SHARED = people.shared;
export const person = z
  .string()
  .refine((name) => PEOPLE.includes(name), 'Not someone who uses this app');

export const householdCode = z.string().min(1).max(200);
export const signIn = z.object({ code: householdCode, name: text });
export const whoUses = z.object({ person });
export const chosenFace = z.object({ face: z.enum(FACES) });
export const pushTarget = z.object({
  deviceToken: z.string().regex(/^[0-9a-f]{32,200}$/i),
  environment: z.enum(['sandbox', 'production']),
});

export const newCook = z.object({ plan: text, mode: z.enum(['home', 'away']) });
export const mark = z.object({
  mark: z.enum(['done', 'skipped', 'undo']),
  by: person.optional(),
  at: time.optional(),
});
export const startStep = z.object({ start: z.boolean() });
export const shift = z.object({
  minutes: z.number().min(-limits.maxTimerMinutes).max(limits.maxTimerMinutes),
});
export const timer = z.object({ text, minutes });
export const timerChange = z.object({ minutes });
export const typedReading = z.object({
  probe: z.number().int().positive(),
  value: z.number().min(limits.temperature.min).max(limits.temperature.max),
});
/** What a probe is in: a part of the food of one step, or nothing. */
export const probeChoice = z.object({
  place: z
    .object({
      stepId: z.string().min(1),
      label: text,
      target: typedReading.shape.value.optional(),
      food: z.string().min(1).nullable().optional(),
    })
    .nullable(),
});
export const speaker = z.object({ on: z.boolean() });
export const spoken = z.object({ alertId: z.string().min(1).max(64), device: text });
/** What a person agreed to make public. Nothing is, unless they said so. */
export const publish = z.object({
  notes: z.boolean().default(false),
  feedback: z.boolean().default(false),
  photos: z.array(z.string()).max(limits.maxReadings).default([]),
});
/** Publishing names the preview somebody looked at, so nothing they did not see goes public. */
export const publishSeen = publish.extend({ fingerprint: z.string().min(1).max(100) });
export const finish = z.object({ publish: publishSeen.optional() });

const temperature = z.number().min(limits.temperature.min).max(limits.temperature.max);
const measured = (kind: 'core-temperature' | 'ambient-temperature') =>
  z.object({ source: text, kind: z.literal(kind), value: temperature, at: time });
const oven = z.object({
  source: text,
  kind: z.literal('oven'),
  setting: text.optional(),
  /** What it is set to. */
  temperature: temperature.optional(),
  /** How hot it is inside. */
  measured: temperature.optional(),
  state: z.enum(['on', 'off']),
  at: time,
});
const reading = z.discriminatedUnion('kind', [
  measured('core-temperature'),
  measured('ambient-temperature'),
  oven,
]);
const KINDS = new Set<unknown>(['core-temperature', 'ambient-temperature', 'oven']);
const isKnownKind = (item: unknown) =>
  typeof item !== 'object' || item === null || !('kind' in item) || KINDS.has(item.kind);

/** A kind of reading invented later is skipped, not refused. */
export const readings = z.object({
  readings: z
    .array(z.unknown())
    .max(limits.maxReadings)
    .transform((items) => items.filter(isKnownKind))
    .pipe(z.array(reading)),
});

/** What a person asks an oven to do. Which modes and how hot is checked where orders are kept. */
export const ovenRequest = z.discriminatedUnion('do', [
  z.object({ do: z.literal('set'), mode: text, temperature: z.number().int() }),
  z.object({ do: z.literal('stop') }),
]);
const ovenBlock = z.enum(['unreachable', 'remote-off', 'busy']);
/** The house asks for the next order, and says which ovens it could set. */
export const ovensSaid = z.object({
  ovens: z
    .array(z.object({ oven: text, can: z.boolean(), why: ovenBlock.optional() }))
    .max(limits.maxReadings),
});
export const orderResult = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), why: z.enum([...ovenBlock.options, 'refused', 'timeout']) }),
]);
