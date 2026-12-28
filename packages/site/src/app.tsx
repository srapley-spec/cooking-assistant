import { useEffect } from 'preact/hooks';
import { useNowPage } from './cook/use-now-page.ts';
import { ROUTES, type RouteName } from './routes.ts';
import { useHomePage } from './home/use-home-page.ts';
import { useRecipesPage } from './library/use-recipes-page.ts';
import { Home } from './screens/home/home.tsx';
import { Now } from './screens/now/now.tsx';
import { Recipes } from './screens/recipes/recipes.tsx';
import { SignIn } from './screens/sign-in/sign-in.tsx';
import { useServices, useStore } from './services.ts';
import { signedIn } from './session/signed-in.tsx';
import { useSignIn } from './session/use-sign-in.ts';

function SignInScreen() {
  return <SignIn form={useSignIn()} />;
}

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
  now: NowScreen,
  signIn: SignInRoute,
  // Each is replaced by its screen as it is built.
  menu: HomeScreen,
  adjust: HomeScreen,
  plan: HomeScreen,
  shop: HomeScreen,
  cook: HomeScreen,
  people: HomeScreen,
  kitchen: HomeScreen,
  add: HomeScreen,
  drafts: HomeScreen,
  proposals: HomeScreen,
  debrief: HomeScreen,
};
