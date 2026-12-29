import type { Kitchen } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { kitchenList } from '../api/private-lists.ts';
import { usePrivateList } from '../household/use-private-list.ts';
import { both, useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useServices } from '../services.ts';
import { addEquipment, addNamed, idFor } from './edit-kitchen.ts';
import { toKitchenView, type KitchenView } from './kitchen-view.ts';

export interface KitchenPageState {
  state: Loaded<KitchenView>;
  saving: boolean;
  problem: string | null;
  /** Which reading of the list this is. What is typed starts again with a new one. */
  reading: number;
  save: (change: (kitchen: Kitchen) => Kitchen) => Promise<boolean>;
  open: (id: string | undefined) => void;
  add: (label: string) => Promise<boolean>;
  /** Adds something recipes ask for, under the name they use. */
  addMissing: (id: string) => void;
}

export function useKitchenPage(asked: string | undefined): KitchenPageState {
  const { state, saving, problem, save } = usePrivateList(kitchenList);
  const catalogue = useLoaded(useServices().loadCatalogue);
  const [picked, open] = useState(asked);
  const loaded = both(state, catalogue.state);

  const add = async (label: string): Promise<boolean> => {
    if (state.kind !== 'ready') return false;
    const id = idFor(state.value.value, label);
    const saved = await save((kitchen) => addEquipment(kitchen, label));
    if (saved) open(id);
    return saved;
  };
  const view: Loaded<KitchenView> =
    loaded.kind === 'ready'
      ? {
          kind: 'ready',
          value: toKitchenView(loaded.value[0].value, loaded.value[1].recipes, picked),
        }
      : loaded;
  return {
    state: view,
    saving,
    problem,
    reading: state.kind === 'ready' ? state.value.reading : 0,
    save,
    open,
    add,
    addMissing: (id) => void save((kitchen) => addNamed(kitchen, id)),
  };
}
