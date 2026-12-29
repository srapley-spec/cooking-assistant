import { Button, LinkButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { CheckRow } from '../../components/check-row.tsx';
import { CookNext } from '../../components/cook-next.tsx';
import { SideBySide } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MealSteps } from '../../components/meal-steps.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { Rows } from '../../components/rows.tsx';
import { StatusFlag } from '../../components/status-flag.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { Caption, SectionTitle, Label } from '../../components/text.tsx';
import { ROUTES, withQuery } from '../../routes.ts';
import type { ShopGroup, ShopRow, ShopView } from '../../shop/shop-view.ts';
import type { Reminders } from '../../shop/use-reminders.ts';
import type { ReadyShop, ShopPage } from '../../shop/use-shop-page.ts';

interface ShopProps {
  page: ShopPage;
  reminders: Reminders;
}

function Line({ row, setToBuy }: { row: ShopRow; setToBuy: ShopPage['setToBuy'] }) {
  return (
    <CheckRow
      text={row.text}
      detail={row.detail}
      checked={row.toBuy}
      onChange={(toBuy) => setToBuy(row.id, toBuy)}
    >
      {row.noAmount && <StatusFlag text="Amount not recorded" tone="neutral" />}
    </CheckRow>
  );
}

function Groups({ groups, setToBuy }: { groups: ShopGroup[]; setToBuy: ShopPage['setToBuy'] }) {
  return (
    <>
      {groups.map(({ label, rows }) => (
        <Card key={label} label={label}>
          <SectionTitle>{label}</SectionTitle>
          <Rows>
            {rows.map((row) => (
              <Line key={row.id} row={row} setToBuy={setToBuy} />
            ))}
          </Rows>
        </Card>
      ))}
    </>
  );
}

function SendCard({ view, reminders }: { view: ShopView; reminders: Reminders }) {
  const { list, sending, said, asText, send } = reminders;
  const { toBuy, total } = view;
  return (
    <Card label="Send to Reminders">
      <Label>Reminders list</Label>
      <SectionTitle>{list}</SectionTitle>
      <Button disabled={sending || toBuy.length === 0} onPress={() => send(toBuy)}>
        {`Add ${toBuy.length} of ${total} to Reminders`}
      </Button>
      <Notice>{said}</Notice>
      {asText && (
        <TextArea label="The list, to copy" value={asText} rows={8} onInput={() => undefined} />
      )}
      <Caption>
        Each item becomes its own reminder, with its quantity. Sending again adds them again.
      </Caption>
    </Card>
  );
}

function Ready({ ready, page, reminders }: ShopProps & { ready: ReadyShop }) {
  const { view, title, id } = ready;
  return (
    <Page title="To buy" label={`${title} · shopping`} wide>
      <MealSteps meal={page.meal} />
      <p>{`${view.summary} Untick what you already have.`}</p>
      <Notice>{page.problem}</Notice>
      <SideBySide
        first={<Groups groups={view.groups} setToBuy={page.setToBuy} />}
        second={
          <>
            <SendCard view={view} reminders={reminders} />
            <CookNext
              primary
              meal={page.meal}
              start="Next: start the cook"
              disabled={page.starting}
              onStart={page.start}
            />
            <LinkButton href={withQuery(ROUTES.plan, { id })}>Back to the plan</LinkButton>
          </>
        }
      />
    </Page>
  );
}

/** One list for the whole meal, worked out from its plan. */
export function ShopScreen({ page, reminders }: ShopProps) {
  if (page.state.kind === 'ready') {
    return <Ready ready={page.state.value} page={page} reminders={reminders} />;
  }
  return (
    <Page title="To buy">
      <MealSteps meal={page.meal} />
      <LoadedView state={page.state}>{() => null}</LoadedView>
    </Page>
  );
}
