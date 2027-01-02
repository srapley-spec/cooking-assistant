import { useCallback, useEffect, useState } from 'preact/hooks';
import { getCupboard } from '../api/cupboard.ts';
import { dateOf } from '../format/time.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';
import { toCupboardView, type CupboardView, type Show } from './cupboard-view.ts';
import { useCupboardChanges, type CupboardChanges } from './use-cupboard-changes.ts';

export interface CupboardPage {
  view: Loaded<CupboardView>;
  setShow: (show: Show) => void;
  text: string;
  setText: (text: string) => void;
  openId: string | null;
  /** The same one again closes it. */
  open: (id: string) => void;
  changes: CupboardChanges;
  problem: string | null;
}

export function useCupboardPage(): CupboardPage {
  const { api, platform } = useServices();
  const load = useCallback(() => getCupboard(api), [api]);
  const list = useLoaded(load, { keep: true });
  const { state, reload } = list;
  useEffect(() => platform.on('app.foreground', reload), [platform, reload]);
  const [show, setShow] = useState<Show>('all');
  const [text, setText] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const today = dateOf(Date.now());
  const changes = useCupboardChanges(list, today);
  return {
    view:
      state.kind === 'ready'
        ? { kind: 'ready', value: toCupboardView(state.value, { today, text, show }) }
        : state,
    ...{ setShow, text, setText, openId, changes },
    open: (id) => setOpenId(id === openId ? null : id),
    problem: changes.problem ?? list.problem,
  };
}
