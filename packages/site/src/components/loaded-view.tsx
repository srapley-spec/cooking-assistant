import type { ComponentChildren } from 'preact';
import type { Loaded } from '../loading/use-loaded.ts';
import { Button } from './button.tsx';
import { Notice } from './notice.tsx';

/** Draws what was fetched, or says why it is not here yet. */
export function LoadedView<T>({
  state,
  children,
}: {
  state: Loaded<T>;
  children: (value: T) => ComponentChildren;
}) {
  if (state.kind === 'ready') return <>{children(state.value)}</>;
  if (state.kind === 'loading') return <p role="status">Loading…</p>;
  return (
    <>
      <Notice>{state.text}</Notice>
      <Button onPress={state.retry}>Try again</Button>
    </>
  );
}
