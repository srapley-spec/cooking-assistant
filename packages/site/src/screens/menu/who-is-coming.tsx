import { Card } from '../../components/card.tsx';
import { ManyChoices } from '../../components/choices.tsx';
import { Stepper } from '../../components/stepper.tsx';
import { Caption, CardTitle } from '../../components/text.tsx';
import meal from '../../config/meal.json';
import { count } from '../../format/words.ts';
import { whoCountsText } from '../../household/who-counts.ts';
import type { MenuPage, OpenMenu } from '../../menu/use-menu-page.ts';
import { invitable, withComing, withOthers } from '../../menu/who-is-coming.ts';
import { ROUTES } from '../../routes.ts';

interface WhoProps {
  open: OpenMenu;
  change: MenuPage['change'];
}

function Names({ open, change }: WhoProps) {
  const { household, draft } = open;
  if (!household) return null;
  return (
    <ManyChoices
      label="People and groups"
      options={invitable(household)}
      selected={draft.coming?.ids ?? []}
      onToggle={(id, on) => change(withComing(draft, id, on))}
    />
  );
}

/** With somebody named, the total is worked out; with nobody named, it is just a number. */
function Numbers({ open, change }: WhoProps) {
  const { draft, counted } = open;
  if (counted) {
    return (
      <>
        <Stepper
          label="Anyone else"
          unit="person"
          value={draft.coming?.others ?? 0}
          min={0}
          max={meal.mostPeople}
          onChange={(others) => change(withOthers(draft, others))}
        />
        <p>{`${count(counted.headCount, 'person', 'people')} eating.`}</p>
      </>
    );
  }
  return (
    <Stepper
      label="People eating"
      unit="person"
      value={draft.headCount}
      min={1}
      max={meal.mostPeople}
      onChange={(headCount) => change({ ...draft, headCount })}
    />
  );
}

export function WhoIsComing(props: WhoProps) {
  const { household, draft } = props.open;
  return (
    <Card label="Who is coming">
      <CardTitle>Who is coming</CardTitle>
      <Names {...props} />
      {household && <Caption>{whoCountsText(household, draft.coming)}</Caption>}
      <Numbers {...props} />
      <Caption>
        Names and preferences stay private to your household. <a href={ROUTES.people}>People</a>
      </Caption>
    </Card>
  );
}
