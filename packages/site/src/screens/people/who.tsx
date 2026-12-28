import { useState } from 'preact/hooks';
import { AddForm } from '../../components/add-form.tsx';
import { Card } from '../../components/card.tsx';
import { Choices, ManyChoices } from '../../components/choices.tsx';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { SaidList } from '../../components/said-list.tsx';
import { Stepper } from '../../components/stepper.tsx';
import { Caption, CardTitle, SectionTitle } from '../../components/text.tsx';
import meal from '../../config/meal.json';
import {
  addNeed,
  removeNeed,
  removePreference,
  removeWho,
  rename,
  setMember,
  setOthers,
  setPreference,
  type NeedIs,
} from '../../household/edit-household.ts';
import type { WhoView } from '../../household/people-view.ts';
import type { PeoplePage } from '../../household/use-people-page.ts';

interface WhoProps {
  who: WhoView;
  page: PeoplePage;
}

const NEED_IS: { id: NeedIs; label: string; ask: string }[] = [
  { id: 'avoid', label: 'Cannot have', ask: 'What they cannot have, such as nuts' },
  { id: 'diet', label: 'Has to be', ask: 'What the food has to be, such as vegetarian' },
];

function Needs({ who, page }: WhoProps) {
  const [is, setIs] = useState<NeedIs>('avoid');
  return (
    <Card tone="safety" label="Needs">
      <CardTitle>Needs</CardTitle>
      <Caption>Hard rules, such as an allergy. Every plan is checked against them.</Caption>
      <SaidList
        items={who.needs}
        disabled={page.saving}
        onRemove={(id) => void page.save((household) => removeNeed(household, id))}
      />
      <Choices
        label="Add a need"
        options={NEED_IS}
        selected={is}
        onSelect={(id) => setIs(id === 'diet' ? 'diet' : 'avoid')}
      />
      {NEED_IS.filter(({ id }) => id === is).map(({ id, ask }) => (
        <AddForm
          key={id}
          label={ask}
          button="Add this need"
          disabled={page.saving}
          onAdd={(term) => page.save((household) => addNeed(household, who.id, id, term))}
        />
      ))}
    </Card>
  );
}

function Preferences({ who, page }: WhoProps) {
  return (
    <Card label="Preferences">
      <CardTitle>How they like it</CardTitle>
      <Caption>Used to work out how much of each to make. A tap changes it.</Caption>
      <SaidList
        items={who.preferences}
        disabled={page.saving}
        onRemove={(id) => void page.save((household) => removePreference(household, id))}
      />
      {who.tastes.map(({ id, label, about, options, liked }) => (
        <Choices
          key={id}
          label={label}
          options={options}
          selected={liked}
          onSelect={(option) =>
            void page.save((household) => setPreference(household, who.id, about, option))
          }
        />
      ))}
    </Card>
  );
}

function Members({ who, page }: WhoProps) {
  if (!who.group) return null;
  const { members, others, from } = who.group;
  return (
    <Card label="Who is in it">
      <ManyChoices
        label="Who is in it"
        options={from}
        selected={members}
        onToggle={(person, on) =>
          void page.save((household) => setMember(household, who.id, person, on))
        }
      />
      <Stepper
        label="Others, not named here"
        unit="person"
        value={others}
        min={0}
        max={meal.mostPeople}
        onChange={(n) => void page.save((household) => setOthers(household, who.id, n))}
      />
    </Card>
  );
}

function Name({ who, page }: WhoProps) {
  return (
    <Card label="Name">
      <AddForm
        key={who.name}
        label="Name"
        button="Save the name"
        value={who.name}
        disabled={page.saving}
        onAdd={(name) => page.save((household) => rename(household, who.id, name))}
      />
      <ConfirmButton
        sure={`Yes, remove ${who.name}`}
        disabled={page.saving}
        onConfirm={() => void page.save((household) => removeWho(household, who.id))}
      >
        {`Remove ${who.name}`}
      </ConfirmButton>
    </Card>
  );
}

/** One person or group. Each change is saved as it is made. */
export function Who(props: WhoProps) {
  return (
    <>
      <SectionTitle>{props.who.name}</SectionTitle>
      {props.who.memberOf && <Caption>{props.who.memberOf}</Caption>}
      <Members {...props} />
      <Needs {...props} />
      <Preferences {...props} />
      <Name {...props} />
    </>
  );
}
