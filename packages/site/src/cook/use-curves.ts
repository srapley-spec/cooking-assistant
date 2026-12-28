import { extendCurves, type ProbeCurve } from '@cooking-assistant/core';
import { useEffect, useState } from 'preact/hooks';
import type { LiveCook } from '../live/cook-connection.ts';
import { useServices } from '../services.ts';

/** What the probes have read: the past from the Worker, then each reading as it arrives. */
export function useCurves({ cook, link }: LiveCook): ProbeCurve[] {
  const { api } = useServices();
  const [curves, setCurves] = useState<ProbeCurve[]>([]);
  const id = cook?.id;
  const probes = cook?.probes;

  useEffect(() => {
    if (probes) setCurves((held) => extendCurves(held, probes));
  }, [probes]);

  // Again after every reconnection, because readings went by while nobody was listening.
  useEffect(() => {
    if (id === undefined || link !== 'live') return;
    let wanted = true;
    void api.curves(id).then(
      (past) => {
        if (wanted) setCurves((held) => (past.length > 0 ? past : held));
      },
      // The plot then starts from now.
      () => undefined,
    );
    return () => {
      wanted = false;
    };
  }, [api, id, link]);

  return probes ? extendCurves(curves, probes) : curves;
}
