import type { FrozenAmount } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { AddLine } from '../../components/add-line.tsx';
import { ButtonRow } from '../../components/button-row.tsx';
import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { Stepper } from '../../components/stepper.tsx';
import { Caption } from '../../components/text.tsx';
import { isCounted, partLeft } from '../../freezer/amounts.ts';
import { wordsFor } from '../../freezer/edit-thing.ts';
import type { FrozenDetails } from '../../freezer/freezer-view.ts';
import { whenText } from '../../freezer/frozen-text.ts';
import type { FreezerPage } from '../../freezer/use-freezer-page.ts';
import { EditForm } from './edit-form.tsx';

const PARTS = [
  { id: '0.75', label: 'About three quarters left' },
  { id: '0.5', label: 'About half left' },
  { id: '0.25', label: 'About a quarter left' },
];

interface ActionsProps {
  open: FrozenDetails;
  page: FreezerPage;
}

interface PanelProps extends ActionsProps {
  close: () => void;
}

interface CountLeftProps {
  amount: FrozenAmount;
  most: number;
  disabled: boolean;
  onSave: (quantity: number) => void;
}

function CountLeft({ amount, most, disabled, onSave }: CountLeftProps) {
  const [quantity, setQuantity] = useState(most);
  return (
    <>
      <Stepper
        label="How many are left?"
        unit={amount.unit ?? 'left'}
        value={quantity}
        min={1}
        max={most}
        onChange={setQuantity}
      />
      <Button kind="primary" disabled={disabled} onPress={() => onSave(quantity)}>
        {`Save: ${quantity} left`}
      </Button>
    </>
  );
}

function UsedSome({ open: { thing, mostLeft }, page, close }: PanelProps) {
  const { amount } = thing;
  const save = (left: FrozenAmount) => {
    page.left(thing, left);
    close();
  };
  if (isCounted(amount)) {
    return (
      <CountLeft
        amount={amount}
        most={mostLeft}
        disabled={page.saving}
        onSave={(quantity) => save({ ...amount, quantity })}
      />
    );
  }
  return (
    <>
      <Choices
        label="How much is left?"
        options={PARTS}
        selected={null}
        onSelect={(part) => save(partLeft(amount, Number(part)))}
      />
      <Caption>A rough answer is fine. For an exact amount, use Change.</Caption>
    </>
  );
}

function Move({ open: { thing, places }, page, close }: PanelProps) {
  const move = async (place: string) => {
    const moved = await page.move(thing, place);
    if (moved) close();
    return moved;
  };
  return (
    <>
      <Choices
        label="Where to?"
        options={places.map((place) => ({ id: place, label: place }))}
        selected={null}
        onSelect={(place) => void move(place)}
      />
      <AddLine label="Somewhere else" action="Move it there" onAdd={move} disabled={page.saving} />
    </>
  );
}

function Change({ open: { thing }, page, close }: PanelProps) {
  return (
    <EditForm
      start={wordsFor(thing)}
      known={whenText(thing, page.today)}
      today={page.today}
      disabled={page.saving}
      onSave={(typed) => void page.edit(thing, typed).then((saved) => saved && close())}
    >
      <Button onPress={close}>Cancel</Button>
    </EditForm>
  );
}

const PANELS = { some: UsedSome, move: Move, change: Change };
type Panel = keyof typeof PANELS;

/** Everything to do with one thing. Each can be undone, so none asks twice. */
export function FrozenActions({ open, page }: ActionsProps) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const toggle = (wanted: Panel) => setPanel(panel === wanted ? null : wanted);
  const Shown = panel && PANELS[panel];
  const { thing } = open;
  return (
    <>
      <ButtonRow>
        <Button cook expanded={panel === 'some'} onPress={() => toggle('some')}>
          Used some
        </Button>
        <Button cook disabled={page.saving} onPress={() => page.gone(thing, 'used')}>
          Used it all
        </Button>
      </ButtonRow>
      <ButtonRow>
        <Button disabled={page.saving} onPress={() => page.gone(thing, 'thrown-away')}>
          Threw it away
        </Button>
        <Button expanded={panel === 'move'} onPress={() => toggle('move')}>
          Move
        </Button>
        <Button expanded={panel === 'change'} onPress={() => toggle('change')}>
          Change
        </Button>
      </ButtonRow>
      {Shown && (
        <Card tone="sunken">
          <Shown open={open} page={page} close={() => setPanel(null)} />
        </Card>
      )}
    </>
  );
}
