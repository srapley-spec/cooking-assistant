import type { AddPage } from '../../add/use-add-page.ts';
import { AssistantProblem, AssistantReply } from '../../components/assistant-reply.tsx';
import { Button, LinkButton, SubmitButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Form } from '../../components/form.tsx';
import { Section } from '../../components/layout.tsx';
import { Notice } from '../../components/notice.tsx';
import { OwnNotes } from '../../components/own-notes.tsx';
import { Page } from '../../components/page.tsx';
import { PhotoPicker } from '../../components/photo-picker.tsx';
import { Caption, Label } from '../../components/text.tsx';
import { count } from '../../format/words.ts';
import { ROUTES, withQuery } from '../../routes.ts';
import { Source } from './source.tsx';

const PREPARING = 'Getting the photos ready…';
/** Until the Worker has the recipe, leaving the page could lose it. */
const SENDING = 'Sending the recipe. Stay on this screen for a moment.';
const READING =
  'Reading the recipe. It can take a few minutes. You can leave this screen: the draft will be in Waiting for you on Home.';

/** The two main ways are as plain as each other. The others are there, and quieter. */
function Choice({ page: { photos, choose } }: { page: AddPage }) {
  return (
    <>
      <PhotoPicker main several onPick={photos.add} disabled={photos.preparing}>
        Take or choose photos
      </PhotoPicker>
      <Button kind="primary" cook onPress={() => choose('link')} disabled={photos.preparing}>
        Paste a link
      </Button>
      <Section>
        <Label>No photo or link?</Label>
        <LinkButton href={ROUTES.newRecipe}>Get ideas for what to cook</LinkButton>
        <Button onPress={() => choose('words')} disabled={photos.preparing}>
          Type it in
        </Button>
      </Section>
    </>
  );
}

function Making({ page }: { page: AddPage }) {
  const { conversation, ready, startAgain, photos, notes, setNotes } = page;
  return (
    <Form onSubmit={() => ready && conversation.send()}>
      <Source page={page} />
      <OwnNotes notes={notes} onInput={setNotes} />
      <AssistantProblem exchange={conversation.exchange} />
      <SubmitButton kind="primary" cook disabled={!ready}>
        Make the recipe
      </SubmitButton>
      <Button onPress={startAgain} disabled={photos.preparing}>
        Add it another way
      </Button>
    </Form>
  );
}

function Ask({ page }: { page: AddPage }) {
  return (
    <>
      <Notice>{page.photos.preparing ? PREPARING : page.photos.problem}</Notice>
      {page.way === null ? <Choice page={page} /> : <Making page={page} />}
      <Caption>You get a draft to check. Nothing is saved until you say so.</Caption>
    </>
  );
}

/** What else was shared with the app from other apps. */
function StillToAdd({ waiting }: Pick<AddPage, 'waiting'>) {
  if (waiting === 0) return null;
  return <Caption>{`${count(waiting, 'more shared recipe')} to add after this one.`}</Caption>;
}

/** From photos, a link or a description to a draft. It never saves a recipe. */
export function Add({ page }: { page: AddPage }) {
  const { conversation, another, draft, waiting } = page;
  const { exchange } = conversation;
  const asking = exchange.state === 'idle' || exchange.state === 'failed';
  return (
    <Page title="Add a recipe" current="add">
      <Card>
        {asking && <Ask page={page} />}
        <AssistantReply
          exchange={exchange}
          waiting={SENDING}
          kept={READING}
          another="Add another recipe"
          again={another}
          next={
            draft && (
              <LinkButton kind="primary" href={withQuery(ROUTES.drafts, { id: draft })}>
                Check the draft
              </LinkButton>
            )
          }
        />
      </Card>
      <StillToAdd waiting={waiting} />
    </Page>
  );
}
