import type { StepStatus } from '@cooking-assistant/core';
import type { Flag } from '../components/status-flag.tsx';

/** How each status is said, on every screen that shows a step. */
export const STEP_FLAGS: Record<StepStatus, Flag> = {
  'not-started': { tone: 'neutral', text: 'Not started' },
  due: { tone: 'now', text: 'Due now' },
  'under-way': { tone: 'neutral', text: 'Under way' },
  done: { tone: 'done', text: 'Done' },
  'overdue-unconfirmed': { tone: 'unconfirmed', text: 'Time passed, not confirmed' },
  skipped: { tone: 'neutral', text: 'Skipped' },
};
