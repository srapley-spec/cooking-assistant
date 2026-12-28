import { useEffect } from 'preact/hooks';
import site from '../site.config.json';
import {
  AddScreen,
  AdjustScreen,
  AskScreen,
  DebriefRoute,
  DraftsRoute,
} from './assistant/screens.tsx';
import { useNowPage } from './cook/use-now-page.ts';
import { ROUTES, type RouteName } from './routes.ts';
import { Home } from './screens/home/home.tsx';
import { Now } from './screens/now/now.tsx';
import { SignIn } from './screens/sign-in/sign-in.tsx';
import { useServices, useStore } from './services.ts';
import { useSignIn } from './session/use-sign-in.ts';

function SignInScreen() {
  return <SignIn form={useSignIn()} />;
}

function NowScreen() {
  const token = useStore(useServices().session.token);
  return token === null ? <SignInScreen /> : <SignedInNow />;
}

function SignedInNow() {
  return <Now page={useNowPage()} />;
}

/** Signing in from its own address goes Home; from a screen that needed it, that screen appears. */
function SignInRoute() {
  const token = useStore(useServices().session.token);
  useEffect(() => {
    if (token !== null) location.replace(ROUTES.home);
  }, [token]);
  return <SignInScreen />;
}

const HomeScreen = () => <Home siteName={site.name} />;

export const SCREENS: Record<RouteName, () => preact.JSX.Element> = {
  home: HomeScreen,
  recipes: HomeScreen,
  now: NowScreen,
  signIn: SignInRoute,
  adjust: AdjustScreen,
  add: AddScreen,
  drafts: DraftsRoute,
  ask: AskScreen,
  debrief: DebriefRoute,
  // Each is replaced by its screen as it is built.
  menu: HomeScreen,
  plan: HomeScreen,
  shop: HomeScreen,
  cook: HomeScreen,
  people: HomeScreen,
  kitchen: HomeScreen,
};
