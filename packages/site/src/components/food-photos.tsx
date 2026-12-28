import { usePicture } from '../photos/use-picture.ts';
import { Button } from './button.tsx';
import './food-photos.css';
import { Caption } from './text.tsx';

export interface FoodPhotoView {
  id: string;
  url: string;
  /** What it is of. */
  of: string;
}

interface FoodPhotosProps {
  photos: FoodPhotoView[];
  remove: (id: string) => void;
  disabled: boolean;
}

function FoodPhoto({
  photo,
  remove,
  disabled,
}: { photo: FoodPhotoView } & Omit<FoodPhotosProps, 'photos'>) {
  const address = usePicture(photo.url);
  return (
    <li class="food-photo">
      {address === null ? (
        <div class="food-photo__picture" />
      ) : (
        <img class="food-photo__picture" src={address} alt={photo.of} />
      )}
      <Caption>{photo.of}</Caption>
      <Button
        label={`Remove photo: ${photo.of}`}
        disabled={disabled}
        onPress={() => remove(photo.id)}
      >
        Remove
      </Button>
    </li>
  );
}

export function FoodPhotos({ photos, ...actions }: FoodPhotosProps) {
  if (photos.length === 0) return null;
  return (
    <ul class="food-photos">
      {photos.map((photo) => (
        <FoodPhoto key={photo.id} photo={photo} {...actions} />
      ))}
    </ul>
  );
}
