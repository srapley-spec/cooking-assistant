import { Validator, type OutputUnit, type Schema } from '@cfworker/json-schema';
import common from '../../../../schemas/common.schema.json' with { type: 'json' };
import type { Problem } from '../problem.ts';

/** These only say that something inside them is wrong, which its own error says better. */
const WRAPPERS = new Set([
  'properties',
  'items',
  'allOf',
  'if',
  '$ref',
  'additionalProperties',
  'propertyNames',
]);
const ALTERNATIVES = new Set(['oneOf', 'anyOf']);

const PLAINLY: Readonly<Record<string, string>> = {
  false: 'is not allowed here',
  not: 'has fields that cannot be used together',
  pattern: 'is not in the right form',
};

function plainly({ keyword, error }: OutputUnit): string {
  if (keyword === 'required') return `needs ${/"[^"]+"/.exec(error)?.[0] ?? 'another field'}`;
  return PLAINLY[keyword] ?? error;
}

const isWithin = (inner: OutputUnit, outer: OutputUnit) =>
  inner !== outer &&
  (inner.instanceLocation === outer.instanceLocation ||
    inner.instanceLocation.startsWith(`${outer.instanceLocation}/`));

function saysSomething(unit: OutputUnit, _: number, all: OutputUnit[]): boolean {
  if (WRAPPERS.has(unit.keyword)) return false;
  return !ALTERNATIVES.has(unit.keyword) || !all.some((other) => isWithin(other, unit));
}

/**
 * Checks a document against a schema, and says what is wrong in plain words. The schema is
 * interpreted, never turned into code, because Workers refuse to run generated code.
 */
export function schemaCheck(schema: unknown): (json: unknown) => Problem[] {
  const validator = new Validator(schema as Schema, '2020-12', false);
  validator.addSchema(common);
  return (json) => {
    if (json === undefined) return [{ path: '', message: 'is missing' }];
    return validator
      .validate(json)
      .errors.filter(saysSomething)
      .map((unit) => ({
        path: unit.instanceLocation.replace(/^#\/?/, ''),
        message: plainly(unit),
      }));
  };
}
