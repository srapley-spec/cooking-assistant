/** The steps of a planned meal, wherever they are read. */
import { Fragment, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Messages } from '../../components/messages.tsx';
import { StepDetails } from '../../components/step-details.tsx';
import { StepRow, StepRows } from '../../components/step-row.tsx';
import { SectionTitle } from '../../components/text.tsx';
import type { PlanRow } from '../../plan/plan-rows.ts';
import type { PlanView } from '../../plan/plan-view.ts';
import type { PlanBlock } from '../../plan/prep-view.ts';
import './plan.css';

/**
 * What could hurt someone, and what will not work. Before everything else on every screen.
 * `works` once it has been cooked, when it is too late to change how it was planned.
 */
export function First({ view, works = false }: { view: PlanView; works?: boolean }) {
  return (
    <>
      <Messages title="Check before serving" tone="safety" lines={view.needs} />
      {works || (
        <Messages title="This plan does not work yet" tone="planned" lines={view.clashes} />
      )}
    </>
  );
}

interface GroupsProps {
  view: PlanView;
  /** What can be done about steps that are done together. */
  above?: ((block: PlanBlock) => ComponentChildren) | undefined;
  draw: (row: PlanRow) => preact.JSX.Element;
}

export function Groups({ view, above, draw }: GroupsProps) {
  return (
    <>
      {view.groups.map(({ label, blocks }) => (
        <section key={label} class="plan__group">
          <SectionTitle>{label}</SectionTitle>
          {blocks.map((block) => (
            <Fragment key={block.id}>
              {above?.(block)}
              <StepRows label={label}>{block.rows.map(draw)}</StepRows>
            </Fragment>
          ))}
        </section>
      ))}
    </>
  );
}

interface InPlaceProps extends Omit<GroupsProps, 'draw'> {
  /** What can be done about one step, under its details. */
  below?: (row: PlanRow) => ComponentChildren;
}

/** One column, where each step opens where it is. */
export function StepsInPlace({ view, above, below }: InPlaceProps) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Groups
      view={view}
      above={above}
      draw={(step) => (
        <StepRow
          key={step.row.id}
          row={step.row}
          open={open === step.row.id}
          onPress={() => setOpen(open === step.row.id ? null : step.row.id)}
        >
          <StepDetails {...step.details}>{below?.(step)}</StepDetails>
        </StepRow>
      )}
    />
  );
}
