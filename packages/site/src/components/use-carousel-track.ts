import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';

/** How long the track must be still before a swipe counts as over. */
const SETTLES_AFTER_MS = 120;

/** The slide whose middle is nearest the middle of what can be seen. */
function nearest(track: HTMLElement): number {
  const middle = track.scrollLeft + track.clientWidth / 2;
  const distances = [...track.children].map((slide) => {
    const { offsetLeft, offsetWidth } = slide as HTMLElement;
    return Math.abs(offsetLeft + offsetWidth / 2 - middle);
  });
  return distances.indexOf(Math.min(...distances));
}

const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Brings a slide to the middle. Only the track moves, never the page. */
function show(track: HTMLElement, at: number, behavior: ScrollBehavior): void {
  const slide = track.children[at] as HTMLElement | undefined;
  if (!slide) return;
  const left = slide.offsetLeft - (track.clientWidth - slide.offsetWidth) / 2;
  track.scrollTo({ left, behavior: prefersStill() ? 'instant' : behavior });
}

/** As tall as one slide, which is also as much of any other slide as is drawn. */
function fit(track: HTMLElement, at: number): void {
  const slide = track.children[at];
  if (slide) track.style.setProperty('--carousel-height', `${slide.clientHeight}px`);
}

/**
 * The track hides what is taller than it, but a browser can still scroll it down to bring a field
 * into view, which cuts off the top of the slide for good. It is put back, and the page is moved
 * by as much instead, so that whatever was being brought into view still is, whoever asked.
 */
function keepLevel(track: HTMLElement | null, current: number): void {
  const down = track?.scrollTop ?? 0;
  if (!track || down === 0) return;
  /** First as tall as its slide is now, or the page may have no room yet to move by as much. */
  fit(track, current);
  track.scrollTop = 0;
  scrollBy({ top: down, behavior: 'instant' });
}

/**
 * Whatever in a slide takes the keyboard is brought into view by moving the page. Browsers differ
 * over doing this for something inside a track that scrolls, and one that does nothing leaves a
 * field out of sight with the typing going into it.
 */
function reveal(track: HTMLElement | null, current: number, taken: EventTarget | null): void {
  if (!track || !(taken instanceof HTMLElement) || taken === track) return;
  fit(track, current);
  track.scrollTop = 0;
  taken.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
}

interface Following {
  /** Which slide is being looked at. */
  current: number;
  /** The slides' ids in order, as one string, so that a change of slides is noticed. */
  order: string;
  onMove: (to: number) => void;
  arrives?: (() => boolean) | undefined;
}

type Track = RefObject<HTMLDivElement | null>;

/**
 * The slide the track has been sent to and has not reached. On a slow device it can pause on the
 * way for longer than a swipe takes to settle, and where it paused is not where anybody stopped.
 */
type Aim = RefObject<number | null>;

/** Follows a move asked for from outside: a button, another search, a slide named in the address. */
function useShown(track: Track, aim: Aim, { current, order }: Following): void {
  const drawn = useRef(false);
  useLayoutEffect(() => {
    const { current: element } = track;
    if (!element) return;
    /** Not there, or on its way somewhere else: a press can come before the last one has arrived. */
    const elsewhere = aim.current !== null && aim.current !== current;
    if (nearest(element) !== current || elsewhere) {
      aim.current = current;
      show(element, current, drawn.current ? 'smooth' : 'instant');
    }
    drawn.current = true;
  }, [track, aim, current, order]);
}

/** As tall as the slide being looked at, and no taller, whatever it turns out to hold. */
function useHeightOfCurrent(track: Track, { current, order }: Following): void {
  useLayoutEffect(() => {
    const { current: element } = track;
    const slide = element?.children[current];
    if (!element || !slide) return undefined;
    fit(element, current);
    const watcher = new ResizeObserver(() => fit(element, current));
    watcher.observe(slide);
    return () => watcher.disconnect();
  }, [track, current, order]);
}

/** Just asked for, it comes to the top of the screen, wherever on the page it was drawn. */
function useArrival(whole: RefObject<HTMLElement | null>, arrives: Following['arrives']): void {
  const asked = useRef(arrives);
  useLayoutEffect(() => {
    if (asked.current?.()) whole.current?.scrollIntoView();
  }, [whole]);
}

/**
 * How much of the top of the screen the page says is covered, by the clock on a phone for one.
 * Scrolling something into view stops short of it by itself; knowing whether to scroll does not.
 */
const coveredTop = (): number =>
  Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;

/** Somebody part of the way down one slide starts the next at its top. */
function useTopOnMove(whole: RefObject<HTMLElement | null>, current: number): void {
  const before = useRef(current);
  useLayoutEffect(() => {
    const moved = before.current !== current;
    before.current = current;
    const { current: element } = whole;
    if (moved && element && element.getBoundingClientRect().top < coveredTop()) {
      element.scrollIntoView();
    }
  }, [whole, current]);
}

/**
 * A swipe passes over slides on its way. Only where it comes to rest counts, and it has not come
 * to rest while a finger is still on it, however long the finger holds still.
 */
function useRest(track: Track, aim: Aim, { current, onMove }: Following) {
  const settled = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held = useRef(false);
  const latest = useRef({ current, onMove });
  latest.current = { current, onMove };
  useEffect(() => () => clearTimeout(settled.current), []);
  const report = () => {
    const { current: element } = track;
    if (!element || held.current) return;
    const at = nearest(element);
    if (aim.current !== null && at !== aim.current) return;
    aim.current = null;
    if (at !== latest.current.current) latest.current.onMove(at);
  };
  const wait = () => {
    clearTimeout(settled.current);
    settled.current = setTimeout(report, SETTLES_AFTER_MS);
  };
  /** A hand on the track takes over from wherever it was being sent. */
  const takeOver = () => {
    aim.current = null;
  };
  const hold = (down: boolean) => () => {
    held.current = down;
    if (down) takeOver();
    else wait();
  };
  const onScroll = () => {
    keepLevel(track.current, latest.current.current);
    wait();
  };
  return {
    onScroll,
    onWheel: takeOver,
    onFocusIn: ({ target }: FocusEvent) => reveal(track.current, latest.current.current, target),
    onTouchStart: hold(true),
    onTouchEnd: hold(false),
    onTouchCancel: hold(false),
  };
}

/**
 * Keeps a track of slides and the slide being looked at in step: the track follows a move asked
 * for from outside, and a swipe that comes to rest is reported. Give `whole` to the carousel,
 * and `track` and what is in `handlers` to the element that scrolls.
 */
export function useCarouselTrack(following: Following) {
  const whole = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const aim = useRef<number | null>(null);
  useShown(track, aim, following);
  useHeightOfCurrent(track, following);
  useTopOnMove(whole, following.current);
  useArrival(whole, following.arrives);
  return { whole, track, handlers: useRest(track, aim, following) };
}
