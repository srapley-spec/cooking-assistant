import type { ComponentChildren } from 'preact';
import { Amounts } from './amounts.tsx';
import { Button } from './button.tsx';
import { Card } from './card.tsx';
import { classes } from './classes.ts';
import { JobHeading } from './job-heading.tsx';
import { StatusFlag, TagRow, type Flag } from './status-flag.tsx';
import { Caption } from './text.tsx';
import './timer-row.css';

export interface TimerRowView {
  id: string;
  /** What this step and the ones after it are for, where that changes. */
  heading?: string;
  /** With a tilde when it is a forecast. */
  clock: string;
  away: string;
  /** What to do when the time comes. */
  text: string;
  /** How much of each thing it takes, where that is not already said further up the list. */
  needs?: string[];
  detail: string;
  /** What the time comes from, then the equipment. */
  tags: string[];
  /** Only for something that needs saying: due, late, or changed by the assistant. */
  flags: Flag[];
  /** The next one to need somebody. */
  next: boolean;
}

interface TimerRowProps {
  row: TimerRowView;
  open: boolean;
  onToggle: () => void;
  /** The steps, and what can be done, shown in place when open. */
  children: ComponentChildren;
}

/**
 * One time that matters, and what to do when it comes: a card of its own, with how far off it is on
 * its tab. It opens where it is.
 */
export function TimerRow({ row, open, onToggle, children }: TimerRowProps) {
  const toggle = open ? 'Hide the steps' : 'Show the steps';
  return (
    <li>
      <JobHeading text={row.heading} />
      <Card
        tone={row.next ? 'now' : 'plain'}
        tabTone={row.next ? 'accent' : 'sage'}
        {...(row.away === '' ? {} : { tab: row.away })}
      >
        <div class={classes('timer', row.next && 'timer--next')}>
          <span class="timer__clock">{row.clock}</span>
          <div class="timer__what">
            <p class="timer__text">{row.text}</p>
            {!open && <Amounts lines={row.needs ?? []} />}
            <Caption>{row.detail}</Caption>
            {row.flags.length > 0 && (
              <div class="tag-row">
                {row.flags.map((flag) => (
                  <StatusFlag key={flag.text} {...flag} />
                ))}
              </div>
            )}
            <TagRow tags={row.tags} />
            {open && children}
            <Button expanded={open} label={`${toggle}: ${row.text}`} onPress={onToggle}>
              {toggle}
            </Button>
          </div>
        </div>
      </Card>
    </li>
  );
}

export function TimerRows({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <ol class="timers" aria-label={label}>
      {children}
    </ol>
  );
}
