import type { Target } from '@cooking-assistant/core';
import { toHeartViews } from '../household/heart-views.ts';
import { useHearts } from '../household/use-hearts.ts';
import { Hearts } from './hearts.tsx';
import { Notice } from './notice.tsx';
import { LoadedView } from './loaded-view.tsx';

/** Everyone's heart for one menu or recipe, saved as it is tapped. Put it on any signed-in screen. */
export function HeartsFor({ target, name }: { target: Target; name: string }) {
  const { loading, busy, problem, toggle } = useHearts(target);
  return (
    <LoadedView state={loading.state}>
      {(known) => (
        <>
          <Hearts of={name} hearts={toHeartViews(known, target)} toggle={toggle} disabled={busy} />
          <Notice>{problem}</Notice>
        </>
      )}
    </LoadedView>
  );
}
