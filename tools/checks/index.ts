import type { Check } from '../lib/repository.ts';
import { compatibilityCheck } from './compatibility.ts';
import { dataCheck } from './data.ts';
import { featuresCheck } from './features.ts';
import { linksCheck } from './links.ts';
import { boardCheck, docsCheck, releaseNoteCheck } from './paperwork.ts';
import { privacyCheck } from './privacy.ts';
import { structureCheck } from './structure.ts';
import { workflowsCheck } from './workflows.ts';

/** The checks written here, by the name `config/checks.json` uses. */
export const CHECKS: Record<string, Check> = {
  structure: structureCheck(),
  privacy: privacyCheck(),
  data: dataCheck(),
  compatibility: compatibilityCheck(),
  features: featuresCheck,
  links: linksCheck,
  docs: docsCheck,
  'release-note': releaseNoteCheck,
  board: boardCheck,
  workflows: workflowsCheck,
};
