import { LinkButton } from '../../components/button.tsx';
import { CookNext } from '../../components/cook-next.tsx';
import { HowMuch } from '../../components/how-much.tsx';
import { SideBySide } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Messages } from '../../components/messages.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { ROUTES, withQuery } from '../../routes.ts';
import type { ReadyShop, ShopPage } from '../../shop/use-shop-page.ts';
import { SendCard, ShoppingGroups } from './shopping-list.tsx';

function Ready({ ready, page }: { ready: ReadyShop; page: ShopPage }) {
  const { view, title, id, summary, problems } = ready;
  const { buying } = page;
  return (
    <Page title="To buy" label={`${title} · shopping`} wide meal={page.meal}>
      <p>{`${summary} Tick what is in the house.`}</p>
      <Messages title="This meal has no list" tone="planned" lines={problems} />
      <Notice>{page.problem}</Notice>
      {page.meal.cook === null && <HowMuch page={page.howMuch} saving={page.starting} />}
      <SideBySide
        first={<ShoppingGroups view={view} buying={buying} />}
        second={
          <>
            <SendCard view={view} buying={buying} />
            <LinkButton href={withQuery(ROUTES.week, { view: 'shopping' })}>
              The list for every meal
            </LinkButton>
            <CookNext
              primary
              meal={page.meal}
              start="Next: start the cook"
              disabled={page.starting}
              isUnsized={page.howMuch?.isOpen ?? false}
              onStart={page.start}
            />
            <LinkButton href={withQuery(ROUTES.plan, { id })}>Back to the plan</LinkButton>
          </>
        }
      />
    </Page>
  );
}

/** What one meal needs, worked out from its plan. */
export function ShopScreen({ page }: { page: ShopPage }) {
  if (page.state.kind === 'ready') return <Ready ready={page.state.value} page={page} />;
  return (
    <Page title="To buy" meal={page.meal}>
      <LoadedView state={page.state}>{() => null}</LoadedView>
    </Page>
  );
}
