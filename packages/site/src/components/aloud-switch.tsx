import type { Aloud } from '../cook/use-aloud.ts';
import { Notice } from './notice.tsx';
import { Switch } from './switch.tsx';
import { Caption } from './text.tsx';

const EXPLAINED: Record<NonNullable<Aloud['state']>, string> = {
  on: 'Each alert is read out on this device while you cook.',
  off: 'Timers and probes make a short sound on this device, with the words on the screen.',
  fixed: 'This version of the app always reads alerts out. Update it in TestFlight to choose.',
};

/** Whether this device reads its alerts out during a cook. */
export function AloudSwitch({ state, set, problem }: Aloud) {
  if (state === null) return null;
  return (
    <>
      {state !== 'fixed' && (
        <Switch label="Read instructions out loud" on={state === 'on'} onChange={set} />
      )}
      <Caption>{EXPLAINED[state]}</Caption>
      <Notice>{problem}</Notice>
    </>
  );
}
