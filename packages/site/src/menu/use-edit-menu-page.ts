import type { Menu } from '@cooking-assistant/core';
import { useCallback, useMemo, useState } from 'preact/hooks';
import { ApiFailure } from '../api/client.ts';
import { storedMenus } from '../api/menus.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { withStoredNow } from '../catalogue/stored-now.ts';
import { menuPath } from '../library/library-text.ts';
import type { ProblemWords } from '../loading/problem-text.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import { editOf, missingFromMenu, newMenuEdit, toMenu } from './edit-menu.ts';
import type { MenuEdit } from './edit-menu.ts';
import { resume, type Resumed } from './resume-menu.ts';
import { saveMenu } from './save-menu.ts';
import { useBackAgain } from './use-back-again.ts';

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
  /** Being saved, or another page is on its way. Nothing can be changed meanwhile. */
  saving: boolean;
  problem: string | null;
}

const TAKEN: ProblemWords = {
  conflict: 'There is already a menu like this. Change the name and save again.',
};

interface Opened {
  was: Menu | null;
  catalogue: Catalogue;
  /** What was changed here on an earlier visit. */
  before: Resumed;
}

type Changed = MenuEdit | null | undefined;

/** The menu as it stands: what was changed now or on an earlier visit, or else as it is stored. */
function openEdit({ was, catalogue, before }: Opened, changed: Changed): OpenMenuEdit {
  const mine = changed === undefined ? before.edit : changed;
  const edit = mine ?? (was ? editOf(was) : newMenuEdit());
  const isChanged = mine !== null;
  const missing = isChanged ? missingFromMenu(edit, was, catalogue.menus) : null;
  return { edit, was, catalogue, isChanged, missing };
}

export function useEditMenuPage(id: string | undefined): EditMenuPage {
  const { address, api, loadCatalogue, menus: keptMenus } = useServices();
  /**
   * What is stored is asked for again. When it cannot be reached, the catalogue is the one the site
   * was built with, and changes kept here must not be judged against an old menu.
   */
  const load = useCallback(async (): Promise<Opened> => {
    const [built, now] = await Promise.all([loadCatalogue(), storedMenus(api)]);
    const catalogue = withStoredNow(built, now);
    const was = id === undefined ? null : now.menus[id];
    if (was === undefined) throw new ApiFailure('not-found', `There is no menu "${id ?? ''}"`);
    const before = resume(keptMenus.read(id), was, now.menus);
    if (before.edit === null) keptMenus.forget(id);
    return { was, catalogue, before };
  }, [api, loadCatalogue, keptMenus, id]);
  const { state } = useLoaded(load);
  /** Undefined until something is changed on this visit, and null once it is all undone. */
  const [changed, setChanged] = useState<Changed>();
  const [leaving, setLeaving] = useState(false);

  const open = useMemo(
    (): Loaded<OpenMenuEdit> =>
      state.kind === 'ready' ? { kind: 'ready', value: openEdit(state.value, changed) } : state,
    [state, changed],
  );

  /** Loads the page anew. What is kept here is then compared with what is stored, and is not lost. */
  const openAgain = useCallback(() => {
    setLeaving(true);
    address.replace(`${address.path}${address.search}`);
  }, [address]);
  /** Come back to after a save, the page is still locked. With changes not saved, it is as it was. */
  const comeBack = useCallback(() => {
    if (leaving) openAgain();
  }, [leaving, openAgain]);
  const isNew = id === undefined;
  const { saving, problem, run } = useSaving(
    isNew ? undefined : openAgain,
    isNew ? TAKEN : undefined,
  );
  useBackAgain(comeBack);

  return {
    state: open,
    isNew,
    notice: state.kind === 'ready' && changed === undefined ? state.value.before.notice : null,
    change(edit) {
      if (open.kind !== 'ready') return;
      setChanged(edit);
      keptMenus.write(id, { edit, was: open.value.was });
    },
    startAgain() {
      keptMenus.forget(id);
      setChanged(null);
    },
    save() {
      if (open.kind !== 'ready') return;
      const { edit, was, catalogue } = open.value;
      const menu = toMenu(edit, was, catalogue.menus);
      void run(async () => {
        await saveMenu(api, menu, was);
        // Nothing may be typed between the save and the next page: it would be kept for no menu.
        setLeaving(true);
        keptMenus.forget(id);
        address.go(menuPath(menu.id));
      });
    },
    saving: saving || leaving,
    problem,
  };
}
