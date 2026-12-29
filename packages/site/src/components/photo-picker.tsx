import type { ComponentChildren } from 'preact';
import './photo-picker.css';

interface PhotoPickerProps {
  children: ComponentChildren;
  onPick: (photo: File) => void;
  disabled?: boolean;
}

/** Takes a photo or chooses one. The device decides which it offers. */
export function PhotoPicker({ children, onPick, disabled }: PhotoPickerProps) {
  return (
    <label class="button button--secondary photo-picker">
      {children}
      <input
        class="visually-hidden"
        type="file"
        accept="image/*"
        disabled={disabled}
        onChange={(event) => {
          const box = event.currentTarget;
          const photo = box.files?.[0];
          // Cleared, so that choosing the same photo again is still a choice.
          box.value = '';
          if (photo) onPick(photo);
        }}
      />
    </label>
  );
}
