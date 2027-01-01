/** Where a generated page lists the equipment, so that a script can hold it to the kitchen's list. */
import { render } from 'preact';
import { EquipmentNeeded } from '../components/equipment-needed.tsx';
import type { Needed } from '../recipe/equipment-view.ts';
import { ServicesContext, type Services } from '../services.ts';

const EQUIPMENT_PLACE = 'recipe-equipment';

export const EquipmentPlace = ({ needed }: { needed: Needed[] }) => (
  <div id={EQUIPMENT_PLACE} data-needed={JSON.stringify(needed)}>
    <EquipmentNeeded needed={needed} />
  </div>
);

/** Draws it again with the services. It changes only for somebody signed in. */
export function fillEquipmentPlace(services: Services): void {
  const place = document.getElementById(EQUIPMENT_PLACE);
  const needed = place?.dataset['needed'];
  if (!place || needed === undefined) return;
  render(
    <ServicesContext.Provider value={services}>
      <EquipmentNeeded needed={JSON.parse(needed) as Needed[]} />
    </ServicesContext.Provider>,
    place,
  );
}
