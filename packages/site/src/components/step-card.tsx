import type { ComponentChildren } from 'preact';
import { Amounts } from './amounts.tsx';
import { classes } from './classes.ts';
import { StatusFlag, TagRow, type Flag } from './status-flag.tsx';
import './step-card.css';
import { Label } from './text.tsx';

export interface StepCardProps {
  heading: string;
  /** The step to act on now, drawn larger and with the ember edge. */
  now?: boolean;
  clock: string;
  away: string;
  text: string;
  /** What to have ready, and how much. */
  needs: string[];
  method: string[];
  tags: string[];
  flag: Flag;
  children?: ComponentChildren;
}

/** One step, large enough to read across a kitchen. */
export function StepCard(props: StepCardProps) {
  const { heading, now, clock, away, text, needs, method, tags, flag, children } = props;
  return (
    <section class={classes('step-card', now && 'step-card--now')} aria-label={heading}>
      <div class="step-card__head">
        <Label tone={now ? 'ember' : 'muted'}>{heading}</Label>
        <StatusFlag {...flag} />
      </div>
      <p class="step-card__when">
        <span class="step-card__clock">{clock}</span> <span>{away}</span>
      </p>
      <h2 class="step-card__text">{text}</h2>
      <TagRow tags={tags} />
      <Amounts lines={needs} />
      {method.length > 0 && (
        // Focusable, because a long method scrolls inside the card.
        <ol class="step-card__method" tabIndex={0} aria-label="Method">
          {method.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      )}
      {children && <div class="step-card__actions">{children}</div>}
    </section>
  );
}
