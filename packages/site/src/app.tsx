import { useEffect, useState } from 'preact/hooks';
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
import { useFreezerPage } from './freezer/use-freezer-page.ts';
import { useInventoryPage } from './freezer/use-inventory-page.ts';
import { useMenuPage } from './menu/use-menu-page.ts';
import { usePlanPage } from './plan/use-plan-page.ts';
import { useQuery } from './query.ts';
import { Cook } from './screens/cook/cook.tsx';
import { useHomePage } from './home/use-home-page.ts';
import { useRecipesPage } from './library/use-recipes-page.ts';
import { Home } from './screens/home/home.tsx';
import { DevicesScreen } from './screens/devices/devices.tsx';
import { FreezerScreen } from './screens/freezer/freezer.tsx';
import { InventoryScreen } from './screens/freezer/inventory.tsx';
import { JoinScreen } from './screens/join/join.tsx';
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
import { signedIn } from './session/signed-in.tsx';
import { useDevicesPage } from './session/use-devices-page.ts';
import { useJoinPage } from './session/use-join-page.ts';
import { useSignIn } from './session/use-sign-in.ts';

function SignInScreen() {
  return <SignIn form={useSignIn()} />;
}

/** Anyone can read a menu. Signing in is asked for once a meal is being planned, and loses nothing. */
function MenuRoute() {
  const page = useMenuPage(useQuery('id') ?? '', useQuery('plan'));
  return page.needsSignIn ? <SignInScreen /> : <MenuScreen page={page} />;
}

const CookScreen = signedIn(() => <Cook page={useCookPage()} wide={useWide()} />);
const NowScreen = signedIn(() => <Now page={useNowPage()} />);

function useHomeOnceSignedIn(isLeaving = true): void {
  const { session, address } = useServices();
  const token = useStore(session.token);
  useEffect(() => {
    if (isLeaving && token !== null) address.replace(ROUTES.home);
  }, [isLeaving, token, address]);
}

/** Signing in from its own address goes Home; from a screen that needed it, that screen appears. */
function SignInRoute() {
  useHomeOnceSignedIn();
  return <SignInScreen />;
}

/** A second invite can be opened on top of the first, which changes only what follows the `#`. */
function JoinRoute() {
  const { address } = useServices();
  const [secret, setSecret] = useState(address.fragment);
  useEffect(() => address.onFragment(setSecret), [address]);
  return <Join key={secret} secret={secret} />;
}

function Join({ secret }: { secret: string }) {
  const page = useJoinPage(secret);
  useHomeOnceSignedIn(page.stage !== 'already');
  return <JoinScreen page={page} />;
}

const HomeScreen = () => <Home page={useHomePage()} />;
const RecipesScreen = () => <Recipes page={useRecipesPage()} />;

export const SCREENS: Record<RouteName, () => preact.JSX.Element> = {
  home: HomeScreen,
  recipes: RecipesScreen,
  cook: CookScreen,
  now: NowScreen,
  signIn: SignInRoute,
  join: JoinRoute,
  menu: MenuRoute,
  plan: signedIn(() => <PlanScreen page={usePlanPage(useQuery('id') ?? '')} />),
  shop: signedIn(() => (
    <ShopScreen page={useShopPage(useQuery('id') ?? '')} reminders={useReminders()} />
  )),
  people: signedIn(() => <PeopleScreen page={usePeoplePage(useQuery('id'))} />),
  kitchen: signedIn(() => <KitchenScreen page={useKitchenPage(useQuery('id'))} />),
  freezer: signedIn(() => <FreezerScreen page={useFreezerPage(useQuery('id'))} />),
  addToFreezer: signedIn(() => <InventoryScreen page={useInventoryPage()} />),
  devices: signedIn(() => <DevicesScreen page={useDevicesPage()} />),
  adjust: AdjustScreen,
  add: AddScreen,
  drafts: DraftsRoute,
  proposals: DraftsRoute,
  ask: AskScreen,
  debrief: DebriefRoute,
};
