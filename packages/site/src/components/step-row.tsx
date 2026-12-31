import type { ComponentChildren } from 'preact';
import { Amounts } from './amounts.tsx';
import { Card } from './card.tsx';
import { classes } from './classes.ts';
import { JobHeading } from './job-heading.tsx';
import { StatusFlag, Tag, type Flag } from './status-flag.tsx';
import './step-row.css';

export interface StepRowView {
  id: string;
  /** What this step and the ones after it are for, where that changes. */
  heading?: string;
  /** Ready to show, with a tilde when it is an estimate. A row with no time says when in words. */
  clock: string;
  text: string;
  /** How much of each thing it takes, where that is not already said further up the list. */
  needs?: string[];
  /** The equipment, or null for none, then whatever else tells this row from its neighbours. */
  tags: string[];
  flag: Flag;
  /** Different from the recipe, for this meal. */
  changed?: boolean;
  /** Set when the recipe itself is not sure of this step. */
  certainty?: Flag;
  /** The one step to act on. */
  now?: boolean;
  /** Finished with, one way or the other. */
  quiet?: boolean;
  /** On one short line, so that it takes little room among the rest. */
  small?: boolean;
}

interface StepRowProps {
  row: StepRowView;
  onPress: () => void;
  /** For a list beside its detail: whether this row is the one shown there. */
  selected?: boolean;
  /** For a row that opens in place: whether it is open. Its details are the children. */
  open?: boolean;
  children?: ComponentChildren;
}

const CHANGED: Flag = { tone: 'planned', text: 'Changed' };

function Summary({ row, open }: { row: StepRowView; open: boolean | undefined }) {
  const [equipment, ...others] = row.tags;
  return (
    <>
      <span class="step-row__when">
        <span class="step-row__clock">{row.clock}</span>
        {equipment !== undefined && <Tag text={equipment} />}
      </span>
      <span class="step-row__what">
        <span>{row.text}</span>
        {!open && <Amounts lines={row.needs ?? []} />}
        <span class="tag-row">
          <StatusFlag {...row.flag} />
          {row.changed && <StatusFlag {...CHANGED} />}
          {row.certainty && <StatusFlag {...row.certainty} />}
          {others.map((tag) => (
            <Tag key={tag} text={tag} />
          ))}
        </span>
      </span>
      {open !== undefined && (
        <span class="step-row__toggle" aria-hidden="true">
          {open ? 'Close' : 'Open'}
        </span>
      )}
    </>
  );
}

/** One step of a plan or a cook. It either opens where it is, or selects what is shown beside it. */
export function StepRow({ row, onPress, selected, open, children }: StepRowProps) {
  const look = classes(
    'row',
    'step-row',
    row.now && 'step-row--now',
    row.quiet && 'step-row--quiet',
    row.small && 'step-row--small',
    (selected ?? open) && 'step-row--chosen',
  );
  return (
    <li class={look}>
      <JobHeading text={row.heading} />
      <button
        type="button"
        class="step-row__button"
        aria-expanded={open}
        aria-current={selected ? 'true' : undefined}
        onClick={onPress}
      >
        <Summary row={row} open={open} />
      </button>
      {open && <div class="step-row__details">{children}</div>}
    </li>
  );
}

export function StepRows({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <Card rows flush>
      <ol aria-label={label}>{children}</ol>
    </Card>
  );
}
