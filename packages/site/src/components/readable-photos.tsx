import type { JpegImage } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { Button } from './button.tsx';
import { Photo, PhotoPages } from './photo-pages.tsx';
import './readable-photos.css';
import { useFocus } from './use-focus.ts';

/** It opens below the row of photos, so it is brought into view, ready to scroll. */
function FullSize({ image }: { image: JpegImage }) {
  const box = useFocus<HTMLElement>(true);
  return (
    <section ref={box} class="readable-photo" aria-label="Photo to read" tabIndex={0}>
      <Photo actualSize image={image} name="The same photo, full size" />
    </section>
  );
}

/** Photos of writing: each opens at its actual size, to move around in and read. */
export function ReadablePhotos({ images }: { images: JpegImage[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const pages = images.map((image, index) => ({ id: String(index), image }));
  const open = pages.find(({ id }) => id === openId);
  return (
    <>
      <PhotoPages
        pages={pages}
        action={({ id }, name) => {
          const isOpen = id === openId;
          return (
            <Button
              label={`${isOpen ? 'Close' : 'Read'} ${name}`}
              onPress={() => setOpenId(isOpen ? null : id)}
            >
              {isOpen ? 'Close' : 'Read'}
            </Button>
          );
        }}
      />
      {open && <FullSize key={open.id} image={open.image} />}
    </>
  );
}
