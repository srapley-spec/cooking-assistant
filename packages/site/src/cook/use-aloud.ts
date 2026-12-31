import { useEffect, useState } from 'preact/hooks';
import { useServices } from '../services.ts';

export interface Aloud {
  /** `fixed` in an app too old to be told. Null until the device has answered. */
  state: 'on' | 'off' | 'fixed' | null;
  set: (on: boolean) => void;
  problem: string | null;
}

const stateOf = (aloud: boolean | undefined): Aloud['state'] => {
  if (aloud === undefined) return 'fixed';
  return aloud ? 'on' : 'off';
};

/** Whether this device says alerts in words. Every screen that shows or changes it uses this. */
export function useAloud(): Aloud {
  const { platform } = useServices();
  const [state, setState] = useState<Aloud['state']>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    void platform.info().then(({ aloud }) => setState(stateOf(aloud)));
  }, [platform]);

  const set = (on: boolean) =>
    void platform.setAloud(on).then((outcome) => {
      if (outcome.ok) setState(stateOf(on));
      setProblem(outcome.ok ? null : outcome.message);
    });
  return { state, set, problem };
}
