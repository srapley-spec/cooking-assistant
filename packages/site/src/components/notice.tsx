import type { ComponentChildren } from 'preact';
import { Card } from './card.tsx';

/** Something the person needs to know now. Announced to a screen reader when it appears. */
export function Notice({ children }: { children: ComponentChildren }) {
  return (
    <div role="status">
      {children && (
        <Card tone="planned">
          <p>{children}</p>
        </Card>
      )}
    </div>
  );
}
