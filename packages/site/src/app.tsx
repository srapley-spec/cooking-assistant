import { useEffect } from 'preact/hooks';
import { useCookPage } from './cook/use-cook-page.ts';
import {
  AddScreen,
  AdjustScreen,
  AskScreen,
  DebriefRoute,
  DraftsRoute,
} from './assistant/screens.tsx';
import { useNowPage } from './cook/use-now-page.ts';
import { useWide } from './cook/use-wide.ts';
import { ROUTES, type RouteName } from './routes.ts';
import { useKitchenPage } from './kitchen/use-kitchen-page.ts';
import { usePeoplePage } from './household/use-people-page.ts';
import { useMenuPage } from './menu/use-menu-page.ts';
import { usePlanPage } from './plan/use-plan-page.ts';
import { useQuery } from './query.ts';
import { stageAhead } from './meal/stage-ahead.tsx';
import { CookAhead } from './screens/cook/cook-ahead.tsx';
import { Cook } from './screens/cook/cook.tsx';
import { useHomePage } from './home/use-home-page.ts';
import { useRecipesPage } from './library/use-recipes-page.ts';
import { Home } from './screens/home/home.tsx';
import { KitchenScreen } from './screens/kitchen/kitchen.tsx';
import { MenuScreen } from './screens/menu/menu.tsx';
import { Now } from './screens/now/now.tsx';
import { PeopleScreen } from './screens/people/people.tsx';
import { PlanScreen } from './screens/plan/plan.tsx';
import { ShopScreen } from './screens/shop/shop.tsx';
import { Recipes } from './screens/recipes/recipes.tsx';
import { SignIn } from './screens/sign-in/sign-in.tsx';
import { useReminders } from './shop/use-reminders.ts';
import { useShopPage } from './shop/use-shop-page.ts';
import { useServices, useStore } from './services.ts';
import { fromAddress } from './session/address.tsx';
import { signedIn } from './session/signed-in.tsx';
import { useSignIn } from './session/use-sign-in.ts';

function SignInScreen() {
  return <SignIn form={useSignIn()} />;
}

/** Anyone can read a menu. Signing in is asked for once a meal is being planned, and loses nothing. */
function MenuRoute() {
  const page = useMenuPage(useQuery('id') ?? '', useQuery('plan'));
  return page.needsSignIn ? <SignInScreen /> : <MenuScreen page={page} />;
}

/** A cook that has not been started, shown from its plan. */
const CookToCome = ({ plan, busy }: { plan: string; busy: boolean }) => (
  <CookAhead page={usePlanPage(plan, 'cook')} busy={busy} />
);

function CookRoute() {
  const page = useCookPage(useQuery('id'));
  const wide = useWide();
  return page.toStart === null ? (
    <Cook page={page} wide={wide} />
  ) : (
    <CookToCome plan={page.toStart} busy={page.view !== null} />
  );
}

/** With only a menu, it is a meal nobody has planned yet. */
const menuOnly = (valueOf: (name: string) => string | undefined) =>
  valueOf('id') === undefined && valueOf('menu') !== undefined ? {} : undefined;
const planId = (valueOf: (name: string) => string | undefined) => valueOf('id');

const CookScreen = signedIn(fromAddress(menuOnly, stageAhead('cook'), CookRoute));
const NowScreen = signedIn(() => <Now page={useNowPage()} />);

/** Signing in from its own address goes Home; from a screen that needed it, that screen appears. */
function SignInRoute() {
  const { session, address } = useServices();
  const token = useStore(session.token);
  useEffect(() => {
    if (token !== null) address.replace(ROUTES.home);
  }, [token, address]);
  return <SignInScreen />;
}

const HomeScreen = () => <Home page={useHomePage()} />;
const RecipesScreen = () => <Recipes page={useRecipesPage()} />;

export const SCREENS: Record<RouteName, () => preact.JSX.Element> = {
  home: HomeScreen,
  recipes: RecipesScreen,
  cook: CookScreen,
  now: NowScreen,
  signIn: SignInRoute,
  menu: MenuRoute,
  plan: signedIn(
    fromAddress(planId, ({ of }) => <PlanScreen page={usePlanPage(of)} />, stageAhead('plan')),
  ),
  shop: signedIn(
    fromAddress(
      planId,
      ({ of }) => <ShopScreen page={useShopPage(of)} reminders={useReminders()} />,
      stageAhead('shop'),
    ),
  ),
  people: signedIn(() => <PeopleScreen page={usePeoplePage(useQuery('id'))} />),
  kitchen: signedIn(() => <KitchenScreen page={useKitchenPage(useQuery('id'))} />),
  adjust: AdjustScreen,
  add: AddScreen,
  drafts: DraftsRoute,
  proposals: DraftsRoute,
  ask: AskScreen,
  debrief: DebriefRoute,
};
