import type { AddPage } from '../../add/use-add-page.ts';
import { Button } from '../../components/button.tsx';
import { Field } from '../../components/field.tsx';
import { PhotoPages } from '../../components/photo-pages.tsx';
import { PhotoPicker } from '../../components/photo-picker.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { Caption } from '../../components/text.tsx';

function Photos({ photos }: Pick<AddPage, 'photos'>) {
  return (
    <>
      <PhotoPages
        pages={photos.pages}
        action={({ id }, name) => (
          <Button label={`Remove ${name}`} onPress={() => photos.remove(id)}>
            Remove
          </Button>
        )}
      />
      {photos.hasRoom && (
        <PhotoPicker several onPick={photos.add} disabled={photos.preparing}>
          Add another page
        </PhotoPicker>
      )}
      <Caption>All the photos make one recipe, read in this order.</Caption>
    </>
  );
}

function Link({ conversation: { text, setText }, ready }: Pick<AddPage, 'conversation' | 'ready'>) {
  return (
    <>
      <Field web focus label="Link to the recipe" value={text} onInput={setText} />
      {text.trim() !== '' && !ready && (
        <Caption>That is not a whole link yet. A link starts with https://</Caption>
      )}
    </>
  );
}

function Words({ conversation: { text, setText } }: Pick<AddPage, 'conversation'>) {
  return (
    <TextArea
      focus
      rows={6}
      label="Type the recipe, or say it with the microphone on your keyboard"
      value={text}
      onInput={setText}
    />
  );
}

/** What the recipe will be read from, whichever way the person chose. */
export function Source({ page }: { page: AddPage }) {
  if (page.way === 'photos') return <Photos photos={page.photos} />;
  return page.way === 'link' ? <Link {...page} /> : <Words {...page} />;
}
