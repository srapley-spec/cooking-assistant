import type { AddPage } from '../../add/use-add-page.ts';
import { AssistantCard } from '../../components/assistant-card.tsx';
import { Button, LinkButton } from '../../components/button.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { PhotoPicker } from '../../components/photo-picker.tsx';
import { Caption } from '../../components/text.tsx';
import { count } from '../../format/words.ts';
import { ROUTES, withQuery } from '../../routes.ts';

function Photo({ page }: { page: AddPage }) {
  return (
    <>
      <Notice>{page.photoProblem}</Notice>
      {page.photo ? (
        <>
          <p>{`Photo added: ${page.photo.name}`}</p>
          <Button onPress={page.removePhoto}>Remove the photo</Button>
        </>
      ) : (
        <PhotoPicker onPick={page.pickPhoto}>Add a photo of the recipe</PhotoPicker>
      )}
    </>
  );
}

/** A web page, a photo or a description, all through one card. It makes a draft, never a recipe. */
export function Add({ page }: { page: AddPage }) {
  return (
    <Page title="Add a recipe" current="home">
      <AssistantCard
        {...page.conversation}
        title="Where is it from?"
        placeholder="Paste a link, or describe the recipe."
        has="It makes a draft for you to check, in our own words, with a link to the source."
        next={
          page.draft && (
            <LinkButton kind="primary" href={withQuery(ROUTES.drafts, { id: page.draft })}>
              Check the draft
            </LinkButton>
          )
        }
      >
        <Photo page={page} />
      </AssistantCard>
      {page.waiting > 0 && (
        <Caption>{`${count(page.waiting, 'more shared recipe')} to add after this one.`}</Caption>
      )}
      <Caption>
        For a voice note, tap the microphone on your keyboard and say the recipe aloud.
      </Caption>
    </Page>
  );
}
