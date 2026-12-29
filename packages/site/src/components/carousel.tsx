import type { ComponentChildren } from 'preact';
import { Button } from './button.tsx';
import './carousel.css';
import { Caption } from './text.tsx';
import { useCarouselTrack } from './use-carousel-track.ts';

export interface Slide {
  id: string;
  /** Said with the slide's place, such as "2 of 6: Lemon posset". */
  name: string;
  content: ComponentChildren;
}

interface CarouselProps {
  /** What is being gone through, such as "Recipes as cards". */
  label: string;
  slides: Slide[];
  /** Which slide is being looked at. */
  current: number;
  /** A swipe has come to rest on another slide, or a button asked for one. */
  onMove: (to: number) => void;
  /** One line on how to use it, for somebody who has not met one. */
  hint?: string;
  /**
   * Asked once, as the carousel is first drawn: whether to bring it to the top of the screen,
   * for when somebody has just asked for it and it would otherwise be drawn out of sight.
   */
  arrives?: () => boolean;
}

/**
 * Things to go through one at a time, by swiping or with the buttons. The track is as tall as the
 * slide being looked at, so the page scrolls down it as it would any page.
 */
export function Carousel({ label, slides, current, onMove, hint, arrives }: CarouselProps) {
  const order = slides.map(({ id }) => id).join('\n');
  const { whole, track, handlers } = useCarouselTrack({ current, order, onMove, arrives });
  const last = slides.length - 1;
  const step = (by: number) => {
    const to = current + by;
    if (to >= 0 && to <= last) onMove(to);
  };
  /** The track takes the keyboard, so the arrows turn the cards as a swipe does. */
  const onKeyDown = (event: KeyboardEvent) => {
    const by = KEYS[event.key];
    if (by === undefined || event.target !== event.currentTarget) return;
    event.preventDefault();
    step(by);
  };
  return (
    <section class="carousel" ref={whole} aria-roledescription="carousel" aria-label={label}>
      {hint && <Caption>{hint}</Caption>}
      <div class="carousel__pager">
        <Button onPress={() => step(-1)} unavailable={current <= 0}>
          Previous
        </Button>
        <p class="carousel__place" role="status">
          {current + 1} of {slides.length}
        </p>
        <Button onPress={() => step(1)} unavailable={current >= last}>
          Next
        </Button>
      </div>
      <div
        class="carousel__track"
        ref={track}
        role="group"
        aria-label={`${label}: swipe, or use the arrow keys`}
        tabIndex={0}
        {...handlers}
        onKeyDown={onKeyDown}
      >
        {slides.map(({ id, name, content }, at) => (
          <div
            key={id}
            class="carousel__slide"
            role="group"
            aria-roledescription="slide"
            aria-label={`${at + 1} of ${slides.length}: ${name}`}
            inert={at !== current}
          >
            {content}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Which way each key goes. */
const KEYS: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };
