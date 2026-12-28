import type { Mark } from '@cooking-assistant/core';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { CookConnection } from '../live/cook-connection.ts';
import { useDeviceClock, useServices, useStore } from '../services.ts';
import { toNowView, type NowView } from './now-view.ts';

interface Marked {
  id: string;
  text: string;
}

export interface NowPage {
  view: NowView;
  signedOut: boolean;
  saving: boolean;
  /** Set when the last tap did not reach the Worker. */
  problem: string | null;
  done: (step: Marked) => void;
  /** The step this device marked last, which it can take back. */
  lastDone: Marked | null;
  undo: () => void;
}

/** After a timeout nobody knows whether the Worker has it. Marking a step twice does no harm. */
const NOT_SAVED = 'That may not have been saved. Check the connection and tap again.';

export function useNowPage(): NowPage {
  const { api, openSocket, platform } = useServices();
  const connection = useMemo(() => new CookConnection(api, openSocket), [api, openSocket]);
  const live = useStore(connection.state);
  const now = useDeviceClock();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [lastDone, setLastDone] = useState<Marked | null>(null);

  useEffect(() => {
    connection.start();
    const stop = platform.on('app.foreground', () => connection.start());
    return () => {
      stop();
      connection.stop();
    };
  }, [connection, platform]);

  const cooking = live.cook !== null && !live.cook.finished;
  useEffect(() => {
    void platform.setCookActive(cooking);
  }, [platform, cooking]);

  async function mark(step: Marked, as: Mark | 'undo'): Promise<void> {
    if (!live.cook || saving) return;
    setSaving(true);
    try {
      connection.accept(await api.markStep(live.cook.id, step.id, as));
      setProblem(null);
      setLastDone(as === 'undo' ? null : step);
    } catch {
      setProblem(NOT_SAVED);
    } finally {
      setSaving(false);
    }
  }

  return {
    view: toNowView(live, now),
    signedOut: live.link === 'signed-out',
    saving,
    problem,
    done: (step) => void mark(step, 'done'),
    lastDone,
    undo: () => {
      if (lastDone) void mark(lastDone, 'undo');
    },
  };
}
