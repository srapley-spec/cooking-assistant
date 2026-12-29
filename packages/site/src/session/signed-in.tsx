import { useServices, useStore } from '../services.ts';
import { SignIn } from '../screens/sign-in/sign-in.tsx';
import { useSignIn } from './use-sign-in.ts';

function SignInHere() {
  return <SignIn form={useSignIn()} />;
}

/** A screen that shows private things. A device that is not signed in is asked to, in its place. */
export const signedIn = (Screen: () => preact.JSX.Element) =>
  function SignedInScreen() {
    const token = useStore(useServices().session.token);
    return token === null ? <SignInHere /> : <Screen />;
  };
