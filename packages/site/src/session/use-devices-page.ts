import { useCallback } from 'preact/hooks';
import { addPasskey, removeWayIn, waysIn, type Ask, type WaysIn } from '../api/passkeys.ts';
import { asSaid, type ProblemWords } from '../loading/problem-text.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import { toDevicesView, type DevicesView, type RemovableRow } from './devices-view.ts';
import { usePasskeysHere } from './use-passkeys-here.ts';

/** Here a refusal has several reasons, and the Worker says which. */
const PROBLEMS: ProblemWords = { conflict: asSaid };

export interface DevicesPage {
  state: Loaded<DevicesView>;
  busy: boolean;
  problem: string | null;
  /** Answers whether it was added. Null where this device cannot have one. */
  add: ((code?: string) => Promise<boolean>) | null;
  remove: (row: RemovableRow) => void;
}

export function useDevicesPage(): DevicesPage {
  const { api, session, platform } = useServices();
  const here = usePasskeysHere();
  const { saving: busy, problem, run } = useSaving();
  const ask: Ask = useCallback((method, path, body) => api.ask(method, path, body), [api]);
  const load = useCallback((): Promise<WaysIn> => waysIn(ask), [ask]);
  const loading = useLoaded(load, { keep: true });
  const { reload } = loading;
  const state: Loaded<DevicesView> =
    loading.state.kind === 'ready'
      ? { kind: 'ready', value: toDevicesView(loading.state.value) }
      : loading.state;

  const change = async (work: () => Promise<void>): Promise<boolean> => {
    const done = await run(work, PROBLEMS);
    // Also after a failure: it may be because the list here is old.
    reload();
    return done;
  };
  const remove = async ({ kind, id }: RemovableRow) => {
    await removeWayIn(ask, kind, id);
    const thisDevice = state.kind === 'ready' ? state.value.thisDevice : null;
    if (kind === 'devices' && id === thisDevice) session.end();
  };
  const canAdd = here && state.kind === 'ready' && state.value.isOnePersons;
  return {
    ...{ state, busy, problem: problem ?? loading.problem },
    add: canAdd ? (code) => change(() => addPasskey(ask, platform.passkeys, code)) : null,
    remove: (row) => void change(() => remove(row)),
  };
}
