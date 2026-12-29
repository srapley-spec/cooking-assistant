import type { FrozenOffer, SpareFood } from '@cooking-assistant/core';
import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { CheckRow } from '../../components/check-row.tsx';
import { Notice } from '../../components/notice.tsx';
import { OfferRow } from '../../components/offer-row.tsx';
import { LinkRow, Rows } from '../../components/rows.tsx';
import { StatusFlag } from '../../components/status-flag.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { Caption, CardTitle, Label } from '../../components/text.tsx';
import type { ShoppingGroup, ShoppingRow, ShoppingView } from '../../shop/shop-view.ts';
import type { Buying } from '../../shop/use-buying.ts';

interface ListProps {
  view: ShoppingView;
  buying: Buying;
}

interface LineProps {
  row: ShoppingRow;
  buying: Buying;
}

/** "1 big bag" cannot be set against 200 g, so then the person says whether it is enough. */
function Frozen({ offer, onUse }: { offer: FrozenOffer; onUse: (thing: string) => void }) {
  const { thing, text, isMeasured } = offer;
  const action = isMeasured ? 'Use it' : 'Yes, use it';
  return (
    <OfferRow
      text={`In the freezer: ${text}${isMeasured ? '' : '. Is that enough?'}`}
      action={action}
      label={`${action}: ${text}, from the freezer`}
      onPress={() => onUse(thing)}
    />
  );
}

/** What is in the house already that would do instead of buying. */
function Offers({ row, buying }: LineProps) {
  return (
    <>
      {row.spare && (
        <OfferRow
          text={`${row.spare} spare in the house`}
          action="Use it"
          label={`Use it: ${row.spare} spare`}
          onPress={() => buying.useSpare(row)}
        />
      )}
      {row.frozen && <Frozen offer={row.frozen} onUse={(thing) => buying.useFrozen(row, thing)} />}
    </>
  );
}

function Line({ row, buying }: LineProps) {
  return (
    <>
      <CheckRow
        text={row.text}
        detail={[row.detail, row.fromSpare].filter(Boolean).join(' · ')}
        note={row.grown}
        checked={buying.isTicked(row)}
        onChange={(inHouse) => buying.tick(row, inHouse)}
      >
        {row.noAmount && <StatusFlag text="Amount not recorded" tone="neutral" />}
      </CheckRow>
      {row.fromFreezer && <LinkRow {...row.fromFreezer} />}
      <Offers row={row} buying={buying} />
    </>
  );
}

function Group({ group, buying }: { group: ShoppingGroup; buying: Buying }) {
  const { title, hint, rows } = group;
  return (
    <Card label={title}>
      <CardTitle>{`${title} · ${rows.length}`}</CardTitle>
      <Caption>{rows.length === 0 ? 'Nothing here.' : hint}</Caption>
      <Rows>
        {rows.map((row) => (
          <Line key={row.id} row={row} buying={buying} />
        ))}
      </Rows>
    </Card>
  );
}

/** Ticked means it is in the house, whoever ticked it and on whichever list. */
export function ShoppingGroups({ view, buying }: ListProps) {
  return (
    <>
      <Notice inSight>{buying.problem}</Notice>
      {view.groups.map((group) => (
        <Group key={group.id} group={group} buying={buying} />
      ))}
    </>
  );
}

/** Food in the house that no meal needs. Never used up without somebody saying so. */
export function SpareCard({ spare, buying }: { spare: SpareFood[]; buying: Buying }) {
  if (spare.length === 0) return null;
  const title = 'In the house, not needed by a meal';
  return (
    <Card label={title}>
      <CardTitle>{title}</CardTitle>
      <Rows>
        {spare.map(({ id, text }) => (
          <OfferRow
            key={id}
            text={text}
            action="Clear"
            label={`Clear ${text}`}
            onPress={() => buying.clearSpare(id)}
          />
        ))}
      </Rows>
      <Caption>
        Bought for a meal you took off the week. The app cannot know it is still good, so use it
        from a line that needs it, or clear it once it is eaten or gone.
      </Caption>
    </Card>
  );
}

function ToCopy({ buying }: { buying: Buying }) {
  const { asText } = buying.reminders;
  return (
    <>
      {asText && (
        <TextArea label="The list, to copy" value={asText} rows={8} onInput={() => undefined} />
      )}
      {buying.noteSent && (
        <Button onPress={buying.noteSent}>These are on a list now: note it here</Button>
      )}
    </>
  );
}

/** Sends what is new, and says when a whole shop has come home. */
export function SendCard({ view, buying }: ListProps) {
  const { toSend, bought } = view;
  const { list, said } = buying.reminders;
  return (
    <Card label="Send to Reminders">
      <Label>Reminders list</Label>
      <CardTitle>{list}</CardTitle>
      <Button
        kind="primary"
        disabled={!buying.canSend || toSend.texts.length === 0}
        onPress={() => buying.send(toSend)}
      >
        {toSend.label}
      </Button>
      <Notice>{said}</Notice>
      <ToCopy buying={buying} />
      <Caption>
        Only what is new goes across. Where a meal needs more of something already on the list, the
        extra is a reminder of its own.
      </Caption>
      {bought && <Button onPress={() => buying.bring(bought.lines)}>{bought.label}</Button>}
      <Caption>
        Ticking something off in Reminders does not reach this app, so say here when food is in the
        house: all of it at once, or one line at a time.
      </Caption>
    </Card>
  );
}
