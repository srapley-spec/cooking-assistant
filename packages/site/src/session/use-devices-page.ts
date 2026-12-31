import type { Face } from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import {
  addPasskey,
  chooseFace,
  removeWayIn,
  waysIn,
  type Ask,
  type WaysIn,
} from '../api/passkeys.ts';
import { useAloud, type Aloud } from '../cook/use-aloud.ts';
import { useLastLayout, type LastLayout } from '../library/use-last-layout.ts';
import { asSaid, type ProblemWords } from '../loading/problem-text.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import { toDevicesView, type DevicesView, type RemovableRow } from './devices-view.ts';
import { useInviting, type Inviting } from './use-inviting.ts';
import { useShowing, type Showing } from './use-showing.ts';
import { usePasskeysHere } from './use-passkeys-here.ts';

/** Here a refusal has several reasons, and the Worker says which. */
const PROBLEMS: ProblemWords = { conflict: asSaid };

export interface DevicesPage {
  state: Loaded<DevicesView>;
  busy: boolean;
  problem: string | null;
  showing: Showing;
  /** Null where this device cannot have a passkey. */
  add: (() => void) | null;
  /** Null on a shared device, which can invite nobody. */
  inviting: Inviting | null;
  chooseFace: (face: Face) => void;
  /** List or cards, the same choice as in Recipes. */
  recipes: LastLayout;
  /** The same choice as on the cook's screen. */
  aloud: Aloud;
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
  const view = state.kind === 'ready' ? state.value : undefined;
  const showing = useShowing(ask, platform.passkeys, here, view);
  const inviting = useInviting(ask, change, showing.shown);
  const isOnePersons = view?.isOnePersons === true;
  // Somebody who can show a passkey here already has one here.
  const canAdd = here && isOnePersons && showing.by !== 'passkey';
  const add = async () => addPasskey(ask, platform.passkeys, await showing.shown());
  return {
    ...{ state, busy, problem: problem ?? loading.problem },
    showing,
    recipes: useLastLayout(),
    aloud: useAloud(),
    add: canAdd ? () => void change(add) : null,
    inviting: isOnePersons ? inviting : null,
    chooseFace: (face) => void change(() => chooseFace(ask, face)),
    remove: (row) => void change(() => remove(row)),
  };
}
