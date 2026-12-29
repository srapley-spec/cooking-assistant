import { Button, SubmitButton } from '../../components/button.tsx';
import { Field } from '../../components/field.tsx';
import { Form } from '../../components/form.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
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

export function SignIn({ form }: { form: SignInForm }) {
  return (
    <Page title="Sign in">
      <Notice>{form.problem}</Notice>
      {form.people ? <WhoUsesIt people={form.people} pick={form.pick} /> : <CodeForm form={form} />}
    </Page>
  );
}
