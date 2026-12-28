import type { CookMode, CookState, CookStep, Mark } from '@cooking-assistant/core';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { ApiFailure, type FailureCode } from '../api/client.ts';
import { CookConnection, type LiveCook } from '../live/cook-connection.ts';
import { useDeviceClock, useServices, useStore } from '../services.ts';
import { asOfNow } from './as-of-now.ts';
import { useAlerts } from './use-alerts.ts';

type MarkedStep = Pick<CookStep, 'id' | 'text'>;

export interface LiveCookControl {
  live: LiveCook;
  /** Marks made on this device that the Worker does not have yet. */
  waiting: number;
  saving: boolean;
  /** Set when the last thing the person did was not saved. */
  problem: string | null;
  mark: (step: MarkedStep, as: Mark | 'undo') => void;
  /** The step this device marked last, which it can take back. */
  lastDone: MarkedStep | null;
  /** Any other change. It needs the Worker, because doing it twice is not harmless. */
  change: (work: (cook: string) => Promise<CookState>) => void;
  start: (plan: string, mode: CookMode) => void;
}

const PROBLEMS: Partial<Record<FailureCode, string>> = {
  invalid: 'That was not accepted. Check what you typed.',
  conflict: 'Something else changed first. Look again before you try once more.',
};
const NOT_SAVED = 'That was not saved. Check the connection and try again.';
const REFUSED = 'That step has changed since. It was not marked.';

function problemWith(error: unknown): string {
  const known = error instanceof ApiFailure ? PROBLEMS[error.code] : undefined;
  return known ?? NOT_SAVED;
}

function useConnection() {
  const { api, local, openSocket, platform } = useServices();
  const connection = useMemo(() => new CookConnection(api, openSocket), [api, openSocket]);
  useEffect(() => {
    const stopFollowing = local.follow(connection);
    connection.start();
    const stopListening = platform.on('app.foreground', () => connection.start());
    return () => {
      stopListening();
      connection.stop();
      stopFollowing();
    };
  }, [connection, local, platform]);
  return connection;
}

/** One change at a time, with what went wrong said in words. */
function useSaving() {
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  async function save(work: () => Promise<void>): Promise<void> {
    if (saving) return;
    setSaving(true);
    try {
      await work();
      setProblem(null);
    } catch (error) {
      setProblem(problemWith(error));
    } finally {
      setSaving(false);
    }
  }
  return { saving, problem, setProblem, save: (work: () => Promise<void>) => void save(work) };
}

/** This device's own marks: shown at once, sent when there is a connection to send them on. */
function useMarks(connection: CookConnection, setProblem: (problem: string | null) => void) {
  const { marks } = useServices().local;
  const queued = useStore(marks.marks);
  const { link, cook, heardAt } = useStore(connection.state);
  const [lastDone, setLastDone] = useState<MarkedStep | null>(null);

  async function send(): Promise<void> {
    const refused = await marks.send((state) => connection.accept(state));
    if (refused.length > 0) setProblem(REFUSED);
  }
  // The Worker speaks every few seconds even when nothing changes. Each time is a chance to send
  // what failed on its own while the connection stayed open.
  useEffect(() => {
    if (link === 'live') void send();
  }, [link, heardAt]);

  const id = cook?.id ?? '';
  return {
    local: useMemo(() => marks.localMarks(id), [marks, id, queued]),
    lastDone,
    add: (step: MarkedStep, as: Mark | 'undo', at: string) => {
      setProblem(null);
      setLastDone(as === 'undo' ? null : step);
      marks.add({ cook: id, stepId: step.id, as, at });
      void send();
    },
  };
}

/** As text, so that it only changes when the recipes do. */
const recipesIn = (cook: CookState | null): string =>
  [...new Set(cook?.steps.flatMap(({ recipeId }) => recipeId ?? []))].sort().join(',');

/** The cook in progress and what can be done to it, for every screen that shows one. */
export function useLiveCook(): LiveCookControl {
  const { api, offline, platform } = useServices();
  const connection = useConnection();
  const heard = useStore(connection.state);
  const deviceNow = useDeviceClock();
  const { saving, problem, setProblem, save } = useSaving();
  const { local, lastDone, add } = useMarks(connection, setProblem);

  const live = useMemo(() => asOfNow(heard, deviceNow, local), [heard, deviceNow, local]);
  const { cook } = live;
  useAlerts(cook);

  const cooking = cook !== null && !cook.finished;
  useEffect(() => {
    void platform.setCookActive(cooking);
  }, [platform, cooking]);

  const recipes = recipesIn(cook);
  useEffect(() => {
    if (recipes !== '') void offline.keepRecipes(recipes.split(','));
  }, [offline, recipes]);

  return {
    live,
    waiting: local.length,
    saving,
    problem,
    lastDone,
    mark: (step, as) => {
      if (cook) add(step, as, cook.now);
    },
    change: (work) => {
      if (cook) save(async () => connection.accept(await work(cook.id)));
    },
    start: (plan, mode) =>
      save(async () => {
        await api.startCook(plan, mode);
        connection.start();
      }),
  };
}
