import { useState } from 'preact/hooks';
import type { DishLook } from '../library/dish-look.ts';
import type { PhotoChanges } from '../library/use-dish-pictures.ts';
import { useSaving } from '../loading/use-saving.ts';
import { Button } from './button.tsx';
import { DishPicture } from './dish-picture.tsx';
import { PictureCredit } from './picture-credit.tsx';
import { pictureOf, PublicPicture } from './public-picture.tsx';
import './dish-photo.css';
import { Notice } from './notice.tsx';
import { PhotoPicker } from './photo-picker.tsx';
import { SureButton } from './sure-button.tsx';
import { Caption } from './text.tsx';

interface DishPhotoProps {
  dish: { id: string; name: string };
  look: DishLook;
  /** Null while the photos are not known, and for anyone not signed in. */
  changes: PhotoChanges | null;
}

interface ChangeableProps extends DishPhotoProps {
  changes: PhotoChanges;
}

const WHOSE = 'Food, not people. Only people signed in can see it.';
/** The photo there now may have been made public with a meal, so this speaks only of a new one. */
const WHOSE_NEWER = 'Food, not people. Only people signed in can see a photo added here.';
const DELETING =
  'This deletes the photo from the app for good, from the meal it was taken at too. If it was made public with that meal, the public copy stays.';

function Changeable({ dish: { id, name }, look, changes }: ChangeableProps) {
  const [open, setOpen] = useState(false);
  const { saving, problem, run } = useSaving();
  const { photo } = look;
  const save = async (work: () => Promise<void>) => {
    if (await run(work)) setOpen(false);
  };
  const picker = (words: string) => (
    <PhotoPicker
      disabled={saving}
      onPick={([chosen]) => chosen && void save(() => changes.add(id, chosen))}
    >
      {words}
    </PhotoPicker>
  );
  return (
    <div class="dish-photo">
      <DishPicture look={look} shape="card" of={pictureOf(name, look)}>
        {photo ? (
          <Button
            expanded={open}
            label={open ? 'Close without changing the photo' : undefined}
            onPress={() => setOpen(!open)}
          >
            {open ? 'Close' : 'Change photo'}
          </Button>
        ) : (
          picker('Add a photo of the dish')
        )}
      </DishPicture>
      <PictureCredit look={look} />
      {photo && open && (
        <div class="dish-photo__choices">
          {picker('Add a newer photo')}
          <SureButton
            warning={DELETING}
            yes="Delete it"
            no="Keep it"
            disabled={saving}
            onSure={() => void save(() => changes.remove(id, photo.id))}
          >
            Delete this photo
          </SureButton>
        </div>
      )}
      {(open || !photo) && <Caption>{photo ? WHOSE_NEWER : WHOSE}</Caption>}
      <div role="status">{saving && <Caption>Saving…</Caption>}</div>
      <Notice>{problem}</Notice>
    </div>
  );
}

/** The picture across the top of a recipe, and for the household, a way to add or change it. */
export function DishPhoto({ dish, look, changes }: DishPhotoProps) {
  if (!changes) return <PublicPicture name={dish.name} look={look} />;
  return <Changeable key={dish.id} dish={dish} look={look} changes={changes} />;
}
