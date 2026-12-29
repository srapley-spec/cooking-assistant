import { Button, SubmitButton } from '../../components/button.tsx';
import { Field } from '../../components/field.tsx';
import { Form } from '../../components/form.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { readable } from '../../format/words.ts';
import type { SignIn as SignInForm } from '../../session/use-sign-in.ts';

type Offer = NonNullable<SignInForm['offer']>;

function WhoUsesIt({ people, pick }: { people: string[]; pick: SignInForm['pick'] }) {
  return (
    <>
      <p>Who mainly uses this device?</p>
      {people.map((person) => (
        <Button key={person} onPress={() => pick(person)}>
          {readable(person)}
        </Button>
      ))}
    </>
  );
}

function PasskeyOffer({ offer, busy }: { offer: Offer; busy: boolean }) {
  return (
    <>
      <p>
        Next time, on this or another of your devices, you can sign in with Face ID or Touch ID
        instead of the household code.
      </p>
      <Button kind="primary" disabled={busy} onPress={offer.accept}>
        Set up Face ID or Touch ID
      </Button>
      <Button disabled={busy} onPress={offer.decline}>
        Not now
      </Button>
    </>
  );
}

/** Face ID first. The code is one tap away, for the first device and as a way back in. */
function FaceFirst({ form, usePasskey }: { form: SignInForm; usePasskey: () => void }) {
  return (
    <>
      <p>Sign in with the passkey you set up on one of your devices.</p>
      <Button kind="primary" disabled={form.busy} onPress={usePasskey}>
        Use Face ID or Touch ID
      </Button>
      <Button disabled={form.busy} onPress={form.showCode}>
        Use the household code instead
      </Button>
    </>
  );
}

function CodeForm({ form }: { form: SignInForm }) {
  return (
    <Form onSubmit={form.submit}>
      <p>Each device signs in once. Recipes can be read without signing in.</p>
      <Field label="Household code" value={form.code} onInput={form.setCode} autocomplete="off" />
      <Field
        label="Name for this device, such as Kitchen iPad"
        value={form.name}
        onInput={form.setName}
        autocomplete="off"
      />
      <SubmitButton kind="primary" disabled={!form.ready}>
        Sign in
      </SubmitButton>
    </Form>
  );
}

function Stage({ form }: { form: SignInForm }) {
  if (form.offer) return <PasskeyOffer offer={form.offer} busy={form.busy} />;
  if (form.people) return <WhoUsesIt people={form.people} pick={form.pick} />;
  if (form.usePasskey) return <FaceFirst form={form} usePasskey={form.usePasskey} />;
  return <CodeForm form={form} />;
}

export function SignIn({ form }: { form: SignInForm }) {
  return (
    <Page title="Sign in">
      <Notice>{form.problem}</Notice>
      <Stage form={form} />
    </Page>
  );
}
