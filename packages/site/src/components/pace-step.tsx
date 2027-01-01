import type { ComponentChildren } from 'preact';
import { Amounts } from './amounts.tsx';
import { Card } from './card.tsx';
import { classes } from './classes.ts';
import { JobHeading } from './job-heading.tsx';
import { StatusFlag, TagRow } from './status-flag.tsx';
import './pace-step.css';

/** One thing that can be done about a step, and what its button says. */
export type PaceAction =
  | { kind: 'start' | 'stop' | 'done' | 'skip' | 'undo'; label: string }
  | { kind: 'more'; label: string; minutes: number };

export interface PaceStepView {
  id: string;
  /** What this step and the ones after it are for, where that changes. */
  heading?: string;
  /** What to do, as the recipe says it, at every stage. */
  text: string;
  /** What to do when it ends, in full, for a step that takes its own time and has begun. */
  then: string | null;
  /** How much of each thing it takes. */
  needs: string[];
  method: string[];
  /** The equipment and its setting. */
  tags: string[];
  /** Null for something done by hand, and once a step is finished. */
  time: {
    state: 'waiting' | 'running' | 'up';
    text: string;
    /** What its start button says, while it waits to be started. */
    start?: string;
  } | null;
  /** How it was finished, or null while it is still to do. */
  finished: string | null;
  /** Different from the recipe, for this meal. */
  changed: boolean;
  /** The first step nobody has finished. */
  next: boolean;
  /** For marking it, and for naming it to whatever changes it. */
  choices: { id: string; text: string; finished: boolean };
  /** What can be done about it, in the order to offer it. The first is the one to do next. */
  actions: PaceAction[];
}

interface PaceStepProps {
  step: PaceStepView;
  /** What can be done about it: always in sight, because there is nothing to find first. */
  children: ComponentChildren;
}

function Time({ time }: { time: NonNullable<PaceStepView['time']> }) {
  return (
    <p class={classes('pace-step__time', `pace-step__time--${time.state}`)} role="status">
      {time.text}
    </p>
  );
}

/** How to do it: in sight for the step in hand and for anything running, a tap away for the rest. */
function Method({ step }: { step: PaceStepView }) {
  if (step.method.length === 0) return null;
  const lines = (
    <ol class="pace-step__method">
      {step.method.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ol>
  );
  const inHand = step.next || (step.time !== null && step.time.state !== 'waiting');
  if (inHand) return lines;
  return (
    <details class="pace-step__how-to">
      <summary>How to do it</summary>
      {lines}
    </details>
  );
}

/** A step that has been dealt with: one quiet line, which still opens to take it back. */
function Finished({ step, children }: PaceStepProps) {
  return (
    <details class="pace-step pace-step--finished">
      <summary>
        <span class="pace-step__tick" aria-hidden="true">
          ✓
        </span>
        <span class="pace-step__text">{step.text}</span>
        <span class="pace-step__how">{step.finished}</span>
      </summary>
      <div class="pace-step__actions">{children}</div>
    </details>
  );
}

/**
 * One step of a cook at its own pace. It stays where it is and says the same thing from start to
 * finish; a step that takes its own time adds how long, then how long is left, then what to do.
 */
export function PaceStep({ step, children }: PaceStepProps) {
  return (
    <li>
      <JobHeading text={step.heading} />
      {step.finished !== null ? (
        <Finished step={step}>{children}</Finished>
      ) : (
        <Card tone={step.next ? 'now' : 'plain'}>
          <div class="pace-step">
            <p class="pace-step__text">{step.text}</p>
            <TagRow tags={step.tags} />
            <Amounts lines={step.needs} />
            <Method step={step} />
            {step.time && <Time time={step.time} />}
            {step.then !== null && <p class="pace-step__then">{step.then}</p>}
            {step.changed && <StatusFlag tone="planned" text="Changed for this meal" />}
            <div class="pace-step__actions">{children}</div>
          </div>
        </Card>
      )}
    </li>
  );
}

export function PaceSteps({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <ol class="pace-steps" aria-label={label}>
      {children}
    </ol>
  );
}
