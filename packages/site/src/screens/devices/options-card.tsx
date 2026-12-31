import { AloudSwitch } from '../../components/aloud-switch.tsx';
import { Card } from '../../components/card.tsx';
import { LayoutChoices } from '../../components/layout-choices.tsx';
import { LinkRow, Rows } from '../../components/rows.tsx';
import { Label } from '../../components/text.tsx';
import type { Aloud } from '../../cook/use-aloud.ts';
import type { LastLayout } from '../../library/use-last-layout.ts';

interface OptionsCardProps {
  /** Where what the person likes is kept. Null on a shared device. */
  tastes: string | null;
  recipes: LastLayout;
  aloud: Aloud;
}

/** What one person, or one device, has a choice about. */
export function OptionsCard({ tastes, recipes, aloud }: OptionsCardProps) {
  return (
    <Card label="Your options">
      <Label>Your options</Label>
      {tastes && (
        <Rows>
          <LinkRow
            href={tastes}
            title="How you like things"
            detail="Your tastes, and anything you cannot have"
          />
        </Rows>
      )}
      <LayoutChoices
        label="Show recipes on this device as"
        layout={recipes.layout}
        onChoose={recipes.choose}
      />
      <AloudSwitch {...aloud} />
    </Card>
  );
}
