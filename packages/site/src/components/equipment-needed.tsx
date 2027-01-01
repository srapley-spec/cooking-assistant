import { useHomeKitchen } from '../kitchen/use-home-kitchen.ts';
import { toEquipmentView, type Needed } from '../recipe/equipment-view.ts';
import { Card } from './card.tsx';
import { Caption, Label } from './text.tsx';

function Lines({ lines }: { lines: string[] }) {
  return (
    <ul class="recipe__options">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

/** What to get out, and how to set it, by the names on the kitchen's own list. */
export function EquipmentNeeded({ needed }: { needed: Needed[] }) {
  const { listed, notListed, everyday } = toEquipmentView(needed, useHomeKitchen());
  if (needed.length === 0) return null;
  return (
    <Card>
      <Label>Equipment you need</Label>
      {listed.length > 0 && <Lines lines={listed} />}
      {notListed.length > 0 && (
        <>
          <Caption>Not on your equipment list:</Caption>
          <Lines lines={notListed} />
        </>
      )}
      {everyday.length > 0 && <Caption>{`And: ${everyday.join(', ')}`}</Caption>}
    </Card>
  );
}
