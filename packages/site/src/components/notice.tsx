import type { ComponentChildren } from 'preact';
import './notice.css';
import { Card } from './card.tsx';
import { classes } from './classes.ts';

interface NoticeProps {
  /** Stays in sight while the part of the page it is in scrolls, as one straight on the page does. */
  inSight?: boolean;
  children: ComponentChildren;
}

/** Something the person needs to know now. Announced to a screen reader when it appears. */
export function Notice({ inSight = false, children }: NoticeProps) {
  return (
    <div class={classes('notice', inSight && 'notice--in-sight')} role="status">
      {children && (
        <Card tone="planned">
          <p>{children}</p>
        </Card>
      )}
    </div>
  );
}
