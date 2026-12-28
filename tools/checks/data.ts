/** Every data file fits its schema, and every schema has examples it accepts and refuses. */
import { Ajv2020 } from 'ajv/dist/2020.js';
import formats from 'ajv-formats';
import { toolConfig } from '../lib/config.ts';
import { matchesAny } from '../lib/globs.ts';
import type { Check, Problem, Repository } from '../lib/repository.ts';

interface SchemaExamples {
  schema: string;
  valid: string[];
  invalid: string[];
}

const SCHEMAS = ['schemas/*.schema.json'];

function examplesOf(repository: Repository, { schema, valid, invalid }: SchemaExamples): Problem[] {
  const ajv = new Ajv2020({ allErrors: true });
  formats.default(ajv);
  const fits = ajv.compile(JSON.parse(repository.read(schema)));
  const matching = (globs: string[]) => repository.files.filter((path) => matchesAny(path, globs));
  const accepted = matching(valid);
  const refused = matching(invalid);

  const problems: Problem[] = accepted.flatMap((path) =>
    fits(JSON.parse(repository.read(path)))
      ? []
      : [{ path, message: ajv.errorsText(fits.errors, { dataVar: '', separator: '; ' }) }],
  );
  for (const path of refused) {
    if (fits(JSON.parse(repository.read(path)))) {
      problems.push({ path, message: `should be refused by ${schema} but is accepted` });
    }
  }
  if (accepted.length === 0) problems.push({ path: schema, message: 'has no valid example' });
  if (refused.length === 0) problems.push({ path: schema, message: 'has no invalid example' });
  return problems;
}

export function dataCheck(listed: SchemaExamples[] = toolConfig('data')): Check {
  return (repository) => {
    const known = listed.map(({ schema }) => schema);
    const unlisted = repository.files
      .filter((path) => matchesAny(path, SCHEMAS) && !known.includes(path))
      .map((path) => ({ path, message: 'is not listed in tools/config/data.json' }));
    return [...unlisted, ...listed.flatMap((entry) => examplesOf(repository, entry))];
  };
}
