import type { Menu } from '@cooking-assistant/core';
import { useCallback, useMemo, useState } from 'preact/hooks';
import { ApiFailure } from '../api/client.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { editMenuPath, menuPath } from '../library/library-text.ts';
import type { ProblemWords } from '../loading/problem-text.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import { editOf, isSameMenu, missingFromMenu, newMenuEdit, toMenu } from './edit-menu.ts';
import type { MenuEdit } from './edit-menu.ts';
import type { KeptMenu } from './kept-menus.ts';
import { saveMenu } from './save-menu.ts';

export interface OpenMenuEdit {
  edit: MenuEdit;
  /** As it was saved, or null for a new one. */
  was: Menu | null;
  catalogue: Catalogue;
  /** What is shown is not all saved. */
  isChanged: boolean;
  /** What to put right before it can be saved. Null when nothing is, or nothing was changed. */
  missing: string | null;
}

export interface EditMenuPage {
  state: Loaded<OpenMenuEdit>;
  isNew: boolean;
  /** Something to know about what was changed here before. */
  notice: string | null;
  change: (edit: MenuEdit) => void;
  /** Goes back to the menu as it was saved, or to an empty one. */
  startAgain: () => void;
  save: () => void;
  saving: boolean;
  problem: string | null;
}

const KEPT = 'These are your changes from before. They are not saved yet.';
const OUT_OF_DATE =
  'Somebody saved this menu after you made changes here, so it is shown as they saved it.';

const TAKEN: ProblemWords = {
  conflict: 'There is already a menu like this. Change the name and save again.',
};

interface Opened {
  was: Menu | null;
  catalogue: Catalogue;
}

/** Changes made to the menu as it was before somebody else saved it cannot be put over theirs. */
const isOutOfDate = (kept: KeptMenu, was: Menu | null): boolean => !isSameMenu(kept.was, was);

const isSavedAlready = ({ edit, was }: KeptMenu, now: Menu | null, { menus }: Catalogue) =>
  now !== null && isSameMenu(toMenu(edit, was, menus), now);

function noticeFor(kept: KeptMenu | null, { was, catalogue }: Opened): string | null {
  if (!kept || isSavedAlready(kept, was, catalogue)) return null;
  return isOutOfDate(kept, was) ? OUT_OF_DATE : KEPT;
}

export function useEditMenuPage(id: string | undefined): EditMenuPage {
  const { address, api, loadCatalogue, menus: keptMenus } = useServices();
  const load = useCallback(async (): Promise<Opened> => {
    const catalogue = await loadCatalogue();
    const was = id === undefined ? null : catalogue.menus[id];
    if (was === undefined) throw new ApiFailure('not-found', `There is no menu "${id ?? ''}"`);
    return { was, catalogue };
  }, [loadCatalogue, id]);
  const { state } = useLoaded(load);
  const [before, setBefore] = useState(() => keptMenus.read(id));
  const [kept, setKept] = useState(before);

  const open = useMemo((): Loaded<OpenMenuEdit> => {
    if (state.kind !== 'ready') return state;
    const { was, catalogue } = state.value;
    const mine = kept && !isOutOfDate(kept, was) ? kept.edit : null;
    const edit = mine ?? (was ? editOf(was) : newMenuEdit());
    const isChanged = mine !== null;
    const missing = isChanged ? missingFromMenu(edit, was, catalogue.menus) : null;
    return { kind: 'ready', value: { edit, was, catalogue, isChanged, missing } };
  }, [state, kept]);

  // The catalogue is read once for each page, so theirs is there only once the page is opened again.
  const showTheirs = useCallback(() => {
    if (id !== undefined) address.go(editMenuPath(id));
  }, [address, id]);
  const { saving, problem, run } = useSaving(showTheirs, id === undefined ? TAKEN : undefined);

  const forget = () => {
    keptMenus.forget(id);
    setBefore(null);
    setKept(null);
  };
  return {
    state: open,
    isNew: id === undefined,
    notice: state.kind === 'ready' ? noticeFor(before, state.value) : null,
    change(edit) {
      if (open.kind !== 'ready') return;
      const now = { edit, was: open.value.was };
      setBefore(null);
      setKept(now);
      keptMenus.write(id, now);
    },
    startAgain: forget,
    save() {
      if (open.kind !== 'ready') return;
      const { edit, was, catalogue } = open.value;
      const menu = toMenu(edit, was, catalogue.menus);
      void run(async () => {
        await saveMenu(api, menu, was);
        keptMenus.forget(id);
        address.go(menuPath(menu.id));
      });
    },
    saving,
    problem,
  };
}
