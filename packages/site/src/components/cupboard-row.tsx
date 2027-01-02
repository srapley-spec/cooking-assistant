import type { CupboardFind, CupboardThing } from '@cooking-assistant/core';
import { lidDateText, pastLidDateText } from '../cupboard/lid-date.ts';
import { formatDayAndMonth } from '../format/time.ts';
import { ButtonRow } from './button-row.tsx';
import { Button } from './button.tsx';
import './offer-row.css';
import { StatusFlag } from './status-flag.tsx';
import { SureButton } from './sure-button.tsx';
import { Caption } from './text.tsx';

interface CupboardRowProps {
  /** What the meals need: "2 tbsp honey". */
  text: string;
  detail: string;
  find: CupboardFind;
  onFound: () => void;
  onBuy: () => void;
}

function Seen({ thing }: { thing: CupboardThing }) {
  const { text, dateOnLid, isDatePast, note, seenOn } = thing;
  const date = dateOnLid && !isDatePast && lidDateText(dateOnLid);
  const day = seenOn && `seen on ${formatDayAndMonth(seenOn)}`;
  return (
    <>
      <Caption>{[text, date, note, day].filter(Boolean).join(' · ')}</Caption>
      {isDatePast && dateOnLid && <StatusFlag tone="planned" text={pastLidDateText(dateOnLid)} />}
    </>
  );
}

/** Something to go and look for. Either answer moves it on, and only a person gives one. */
export function CupboardRow({ text, detail, find, onFound, onBuy }: CupboardRowProps) {
  const { seenOn, things, checks } = find;
  return (
    <li class="row offer-row offer-row--check">
      <div>
        <p>{text}</p>
        <Caption>{detail}</Caption>
      </div>
      <div>
        <Caption>{`Seen in the cupboard on ${formatDayAndMonth(seenOn)}:`}</Caption>
        {things.map((thing) => (
          <Seen key={JSON.stringify(thing)} thing={thing} />
        ))}
      </div>
      {checks?.map(({ message }) => (
        <p key={message}>{message}</p>
      ))}
      <ButtonRow>
        {checks ? (
          <SureButton
            // Another need has to be looked at from the start.
            key={checks.map(({ message }) => message).join(' ')}
            warning="Read the packet or the label first. If you can’t tell, buy some instead."
            yes="I’ve checked, we have it"
            no="Leave it for now"
            label={`We have it: ${text}`}
            onSure={onFound}
          >
            We have it
          </SureButton>
        ) : (
          <Button label={`We have it: ${text}`} onPress={onFound}>
            We have it
          </Button>
        )}
        <Button label={`Buy it: ${text}`} onPress={onBuy}>
          Buy it
        </Button>
      </ButtonRow>
    </li>
  );
}
