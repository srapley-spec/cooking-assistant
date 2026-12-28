import { useEffect } from 'preact/hooks';
import site from '../site.config.json';
import { useCookPage } from './cook/use-cook-page.ts';
import { useNowPage } from './cook/use-now-page.ts';
import { useWide } from './cook/use-wide.ts';
import { ROUTES, type RouteName } from './routes.ts';
import { Cook } from './screens/cook/cook.tsx';
import { Home } from './screens/home/home.tsx';
import { Now } from './screens/now/now.tsx';
import { SignIn } from './screens/sign-in/sign-in.tsx';
import { useServices, useStore } from './services.ts';
import { useSignIn } from './session/use-sign-in.ts';

function SignInScreen() {
  return <SignIn form={useSignIn()} />;
}

/** A screen that only a signed-in device may see. Signing in shows it. */
const signedIn = (Screen: () => preact.JSX.Element) =>
  function SignedIn() {
    const token = useStore(useServices().session.token);
    return token === null ? <SignInScreen /> : <Screen />;
  };

const NowScreen = () => <Now page={useNowPage()} />;
const CookScreen = () => <Cook page={useCookPage()} wide={useWide()} />;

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
  cook: signedIn(CookScreen),
  now: signedIn(NowScreen),
  signIn: SignInRoute,
};
