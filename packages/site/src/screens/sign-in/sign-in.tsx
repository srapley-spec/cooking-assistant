import { Button, SubmitButton } from '../../components/button.tsx';
import { Field } from '../../components/field.tsx';
import { Form } from '../../components/form.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { PasskeyOffer } from '../../components/passkey-offer.tsx';
import { readable } from '../../format/words.ts';
import type { SignIn as SignInForm } from '../../session/use-sign-in.ts';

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

/** Face ID first. Typing is one tap away, for a first device and as a way back in. */
function FaceFirst({ form, usePasskey }: { form: SignInForm; usePasskey: () => void }) {
  return (
    <>
      <p>Sign in with the passkey you set up on one of your devices.</p>
      <Button kind="primary" disabled={form.busy} onPress={usePasskey}>
        Use Face ID or Touch ID
      </Button>
      <Button disabled={form.busy} onPress={form.typeInstead}>
        Sign in another way
      </Button>
    </>
  );
}

function TypedForm({ form }: { form: SignInForm }) {
  return (
    <Form onSubmit={form.submit}>
      <p>
        On a phone that is signed in, open People, then “Face ID and signed-in devices”, and get a
        number for this device. Each device signs in once.
      </p>
      <Field
        label="Number from that phone, or the household code"
        value={form.typed}
        onInput={form.setTyped}
        autocomplete="off"
      />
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
  return <TypedForm form={form} />;
}

export function SignIn({ form }: { form: SignInForm }) {
  return (
    <Page title="Sign in">
      <Notice>{form.problem}</Notice>
      <Stage form={form} />
    </Page>
  );
}
