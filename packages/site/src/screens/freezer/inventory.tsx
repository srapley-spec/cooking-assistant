import { AddLine } from '../../components/add-line.tsx';
import { AssistantProblem } from '../../components/assistant-reply.tsx';
import { Button, LinkButton, SubmitButton } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Form } from '../../components/form.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { PhotoPages } from '../../components/photo-pages.tsx';
import { PhotoPicker } from '../../components/photo-picker.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { Caption, Label } from '../../components/text.tsx';
import { things } from '../../freezer/inventory.ts';
import type { InventoryPage, Step } from '../../freezer/use-inventory-page.ts';
import { ROUTES } from '../../routes.ts';
import { CheckList } from './check-list.tsx';

interface PageProps {
  page: InventoryPage;
}

const BUSY = {
  photos: 'Getting the photos ready…',
  reading: 'Making the list. It can take a minute. Keep this screen open.',
};

function Done({ page: { done } }: PageProps) {
  if (done.length === 0) return null;
  return (
    <Card tone="sunken" label="Done">
      <Label>Done</Label>
      {done.map(({ place, count }, index) => (
        <p key={index}>{`✓ ${place}: ${things(count)}`}</p>
      ))}
    </Card>
  );
}

function ChoosePlace({ page }: PageProps) {
  const { start } = page;
  return (
    <>
      <p>
        One drawer or shelf at a time. Each one is saved when you finish it, so you can stop
        whenever your hands are cold.
      </p>
      <Done page={page} />
      <Label>Tap the one you are at</Label>
      <LoadedView state={page.places}>
        {(places) =>
          places.map((place) => (
            <Button key={place} cook onPress={() => start(place)}>
              {place}
            </Button>
          ))
        }
      </LoadedView>
      <AddLine
        label="Or what you call it at home"
        action="Use this name"
        onAdd={(place) => {
          start(place);
          return true;
        }}
      />
    </>
  );
}

function SayOrType({ page: { conversation, photos, busy } }: PageProps) {
  const disabled = busy !== null || !conversation.canSend;
  return (
    <Card>
      <Form onSubmit={() => !disabled && conversation.send()}>
        <TextArea
          focus
          rows={5}
          label="Say it or type it"
          placeholder="two chicken thighs, big bag of peas, lamb mince from October"
          value={conversation.text}
          onInput={conversation.setText}
        />
        <Caption>
          To speak, use the microphone on your keyboard. Read the drawer out as you lift things.
          Rough is fine: you check the list next.
        </Caption>
        <PhotoPages
          pages={photos.pages}
          action={({ id }, name) => (
            <Button label={`Remove ${name}`} onPress={() => photos.remove(id)}>
              Remove
            </Button>
          )}
        />
        <AssistantProblem exchange={conversation.exchange} />
        <SubmitButton kind="primary" cook disabled={disabled}>
          Make the list
        </SubmitButton>
      </Form>
    </Card>
  );
}

function Ways({ page }: PageProps) {
  const { photos, busy } = page;
  const disabled = busy !== null;
  return (
    <>
      <p>Say what you can see. You do not need weights or dates: a name is enough.</p>
      <SayOrType page={page} />
      <Notice>{busy ? BUSY[busy] : photos.problem}</Notice>
      <Label>Other ways</Label>
      {photos.hasRoom && (
        <PhotoPicker main quiet several onPick={photos.add} disabled={disabled}>
          Take a photo
        </PhotoPicker>
      )}
      <Caption>Of the open drawer or of the labels. It only sees what is on top.</Caption>
      <Button cook disabled={disabled} onPress={page.oneAtATime}>
        Add one thing at a time
      </Button>
      <Button cook disabled={disabled} onPress={page.toPlaces}>
        Back: a different place
      </Button>
    </>
  );
}

function Saved({ page }: PageProps) {
  return (
    <>
      <Done page={page} />
      <Button kind="primary" cook onPress={page.toPlaces}>
        Next drawer
      </Button>
      <LinkButton cook href={ROUTES.freezer}>
        That is enough for now
      </LinkButton>
      <Caption>You can stop here and do the rest another day.</Caption>
    </>
  );
}

const STEPS: Record<Step, { title: (place: string) => string; Shown: typeof Ways }> = {
  place: { title: () => 'Which part are you doing?', Shown: ChoosePlace },
  ways: { title: (place) => `${place}: what is in it?`, Shown: Ways },
  check: { title: (place) => `${place}: check the list`, Shown: CheckList },
  saved: { title: () => 'Saved', Shown: Saved },
};

/** The first inventory, and anything put in later: one drawer at a time, standing at the freezer. */
export function InventoryScreen({ page }: PageProps) {
  const { title, Shown } = STEPS[page.step];
  return (
    <Page title={title(page.place)} label="Freezer">
      <Shown page={page} />
    </Page>
  );
}
