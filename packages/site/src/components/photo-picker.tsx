import type { ComponentChildren } from 'preact';
import { classes } from './classes.ts';
import './photo-picker.css';

interface PhotoPickerProps {
  children: ComponentChildren;
  onPick: (photos: File[]) => void;
  /** Lets several be chosen at once. */
  several?: boolean;
  /** As large as the biggest button, for the main thing on a screen. */
  main?: boolean;
  /** As large, but not the main thing on the screen. */
  quiet?: boolean;
  disabled?: boolean;
}

/** Takes a photo or chooses one. The device decides which it offers. */
export function PhotoPicker({
  children,
  onPick,
  several,
  main,
  quiet,
  disabled,
}: PhotoPickerProps) {
  return (
    <label
      class={classes(
        'button',
        main && !quiet ? 'button--primary' : 'button--secondary',
        main && 'button--cook',
        'photo-picker',
        main && 'photo-picker--main',
      )}
    >
      {children}
      <input
        class="visually-hidden"
        type="file"
        accept="image/*"
        multiple={several}
        disabled={disabled}
        onChange={(event) => {
          const box = event.currentTarget;
          const photos = [...(box.files ?? [])];
          // Cleared, so that choosing the same photo again is still a choice.
          box.value = '';
          if (photos.length > 0) onPick(photos);
        }}
      />
    </label>
  );
}
