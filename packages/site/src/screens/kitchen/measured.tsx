import { useCallback } from 'preact/hooks';
import { getMeasured } from '../../api/private-lists.ts';
import { Card } from '../../components/card.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import type { EquipmentView } from '../../kitchen/kitchen-view.ts';
import { measuredFor } from '../../kitchen/measured-view.ts';
import { useLoaded } from '../../loading/use-loaded.ts';
import { useServices } from '../../services.ts';

/** What the app has learned about one piece from the meals cooked with it. */
export function WhatItHasDone({ open }: { open: EquipmentView }) {
  const { api } = useServices();
  const { state } = useLoaded(useCallback(() => getMeasured(api), [api]));
  return (
    <Card label="What it has done here">
      <SectionTitle>What it has done here</SectionTitle>
      <LoadedView state={state}>
        {(all) => {
          const rows = measuredFor(all, [open.id, ...open.alsoFor]);
          return rows.length === 0 ? (
            <Caption>
              Nothing yet. When you cook a meal in the app and end it, how long each step took here
              is added by itself, and new recipes use it. Mark each step done as you go, such as the
              oven being hot, so that the times are right.
            </Caption>
          ) : (
            rows.map(({ title, detail }, index) => (
              <div key={index}>
                <strong>{title}</strong>
                <Caption>{detail}</Caption>
              </div>
            ))
          );
        }}
      </LoadedView>
    </Card>
  );
}
