import type { SpareFood } from '@cooking-assistant/core';
import { Button, LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { CheckedOfferRow } from '../../components/checked-offer.tsx';
import { CheckRow } from '../../components/check-row.tsx';
import { CupboardRow } from '../../components/cupboard-row.tsx';
import { FrozenOfferRow } from '../../components/frozen-offer.tsx';
import { Notice } from '../../components/notice.tsx';
import { OfferRow } from '../../components/offer-row.tsx';
import { LinkRow, Rows } from '../../components/rows.tsx';
import { StatusFlag } from '../../components/status-flag.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { Caption, CardTitle, Label } from '../../components/text.tsx';
import { ROUTES } from '../../routes.ts';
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

function SpareOffer({ row, buying }: LineProps) {
  const { spare, spareChecks } = row;
  if (!spare) return null;
  const text = `${spare} spare in the house`;
  const onUse = () => buying.useSpare(row);
  if (spareChecks) {
    const label = `Check it: ${spare} spare`;
    const yes = 'I’ve checked, use it';
    return <CheckedOfferRow {...{ text, label, yes, onUse }} checks={spareChecks} />;
  }
  return <OfferRow text={text} action="Use it" label={`Use it: ${spare} spare`} onPress={onUse} />;
}

/** What is in the house already that would do instead of buying. */
function Offers({ row, buying }: LineProps) {
  const { frozen } = row;
  return (
    <>
      <SpareOffer row={row} buying={buying} />
      {frozen && <FrozenOfferRow offer={frozen} onUse={() => buying.useFrozen(row, frozen)} />}
    </>
  );
}

/** What is needed, to tick once it is in the house, or to look for in the cupboard first. */
function Needed({ row, buying }: LineProps) {
  const { text, cupboard } = row;
  const detail = [row.detail, row.fromSpare].filter(Boolean).join(' · ');
  if (cupboard) {
    const onFound = () => buying.useCupboard(row, cupboard);
    const onBuy = () => buying.notInCupboard(row);
    return <CupboardRow {...{ text, detail, onFound, onBuy }} find={cupboard} />;
  }
  return (
    <CheckRow
      text={text}
      detail={detail}
      note={row.grown}
      checked={buying.isTicked(row)}
      onChange={(inHouse) => buying.tick(row, inHouse)}
    >
      {row.noAmount && <StatusFlag text="Amount not recorded" tone="neutral" />}
    </CheckRow>
  );
}

function Line({ row, buying }: LineProps) {
  return (
    <>
      <Needed row={row} buying={buying} />
      {row.fromFreezer && <LinkRow {...row.fromFreezer} />}
      <Offers row={row} buying={buying} />
    </>
  );
}

function Group({ group, buying }: { group: ShoppingGroup; buying: Buying }) {
  const { id, title, hint, rows } = group;
  return (
    <Card label={title}>
      <CardTitle>{`${title} · ${rows.length}`}</CardTitle>
      <Caption>{rows.length === 0 ? 'Nothing here.' : hint}</Caption>
      <Rows>
        {rows.map((row) => (
          <Line key={row.id} row={row} buying={buying} />
        ))}
      </Rows>
      {id === 'to-check' && (
        <LinkButton href={ROUTES.cupboard}>Change what is in the cupboard</LinkButton>
      )}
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
      {toSend.notYet && <Caption>{toSend.notYet}</Caption>}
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
