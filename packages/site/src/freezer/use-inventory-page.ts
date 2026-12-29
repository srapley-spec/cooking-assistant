import { MAX_FREEZER_PHOTOS, type AssistantReply } from '@cooking-assistant/core';
import { useCallback, useRef, useState } from 'preact/hooks';
import { getFreezer } from '../api/freezer.ts';
import { useAssistant, type Conversation } from '../assistant/use-assistant.ts';
import { dateOf } from '../format/time.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { usePhotoPages, type PhotoPages } from '../photos/use-photo-pages.ts';
import { useServices } from '../services.ts';
import type { ThingWords } from './edit-thing.ts';
import { toLines, toSave, typedLine, type CheckLine, type WhenFrozen } from './inventory.ts';
import { placesFor } from './places.ts';
import { DrawerSaver } from './save-drawer.ts';

const PHOTO_LIMIT = {
  max: MAX_FREEZER_PHOTOS,
  tooMany: `One drawer can have ${MAX_FREEZER_PHOTOS} photos at most. The rest were left out.`,
};
const READ_PHOTOS = 'List what is in these photos of one drawer.';

/** `ways` is saying, typing or photographing it; `check` is the list before it is saved. */
export type Step = 'place' | 'ways' | 'check' | 'saved';

export interface Done {
  place: string;
  count: number;
}

export interface InventoryPage {
  step: Step;
  today: string;
  places: Loaded<string[]>;
  place: string;
  start: (place: string) => void;
  /** Back to choosing a place. An answer still to come is dropped, and whatever is on the list and not saved is dropped. */
  toPlaces: () => void;
  /** Back to saying it, with the list dropped. */
  toWays: () => void;
  photos: PhotoPages;
  conversation: Conversation;
  /** Getting photos ready, or waiting for the list. Null when it is neither. */
  busy: 'photos' | 'reading' | null;
  oneAtATime: () => void;
  /** Whether what is missing is typed in boxes, not read by the assistant. */
  byHand: boolean;
  lines: CheckLine[];
  /** A made-up reply, sent while no assistant is connected. It is never saved. */
  isExample: boolean;
  add: (typed: ThingWords) => void;
  change: (line: CheckLine) => void;
  remove: (id: string) => void;
  when: WhenFrozen | null;
  setWhen: (when: WhenFrozen) => void;
  save: () => void;
  saving: boolean;
  problem: string | null;
  done: Done[];
}

const busyWith = (photos: PhotoPages, { exchange }: Conversation): InventoryPage['busy'] =>
  exchange.state === 'waiting' ? 'reading' : photos.preparing ? 'photos' : null;

/** What is on the list for one drawer, and nothing yet for the next. */
function useDrawer() {
  const [lines, setLines] = useState<CheckLine[]>([]);
  const [when, setWhen] = useState<WhenFrozen | null>(null);
  const [isExample, setIsExample] = useState(false);
  return {
    lines,
    when,
    setWhen,
    isExample,
    add: (more: CheckLine[]) => setLines((before) => [...before, ...more]),
    change: (line: CheckLine) =>
      setLines((before) => before.map((one) => (one.id === line.id ? line : one))),
    remove: (id: string) => setLines((before) => before.filter((one) => one.id !== id)),
    read: ({ frozen = [], example = false }: AssistantReply) => {
      setLines((before) => [...before, ...toLines(frozen)]);
      setIsExample((was) => was || example);
    },
    clear: () => {
      setLines([]);
      setWhen(null);
      setIsExample(false);
    },
  };
}

/** The places to choose from: the ones already in use come first. */
function usePlaces() {
  const { api } = useServices();
  const load = useCallback(async () => placesFor(await getFreezer(api)), [api]);
  return useLoaded(load, { keep: true });
}

/** What is said, typed or photographed, sent to be read into a list. */
function useReading(onRead: (reply: AssistantReply) => void) {
  const photos = usePhotoPages(PHOTO_LIMIT);
  const images = photos.pages.map(({ image }) => image);
  const conversation: Conversation = useAssistant({
    job: 'list-freezer',
    context: () => ({}),
    pictures: images.length > 0 ? { images, ask: READ_PHOTOS } : null,
    inWords: () => '',
    onReply: (reply) => {
      forget();
      onRead(reply);
    },
  });
  const forget = () => {
    photos.clear();
    conversation.again();
  };
  return { photos, conversation, forget };
}

export function useInventoryPage(): InventoryPage {
  const { api } = useServices();
  const places = usePlaces();
  const { saving, problem, run } = useSaving();
  const [step, setStep] = useState<Step>('place');
  const [place, setPlace] = useState('');
  const [byHand, setByHand] = useState(false);
  const [done, setDone] = useState<Done[]>([]);
  const drawer = useDrawer();
  const saver = useRef(new DrawerSaver(api));
  const today = dateOf(Date.now());

  const { photos, conversation, forget } = useReading((reply) => {
    drawer.read(reply);
    setStep('check');
  });

  const empty = () => {
    drawer.clear();
    forget();
    setByHand(false);
  };
  const goTo = (next: Step) => () => {
    empty();
    setStep(next);
  };
  /** An earlier try at saving may have arrived, so it is taken back first. */
  const leaveFor = (next: Step) => () =>
    void run(async () => {
      await saver.current.takeBack();
      goTo(next)();
    });
  const save = () =>
    void run(async () => {
      await saver.current.save(toSave(drawer.lines, { place, when: drawer.when, today }));
      setDone((before) => [...before, { place, count: drawer.lines.length }]);
      places.reload();
      goTo('saved')();
    });

  return {
    ...{ step, today, place, places: places.state, done },
    ...{ photos, conversation, busy: busyWith(photos, conversation) },
    ...{ byHand, lines: drawer.lines, isExample: drawer.isExample, when: drawer.when },
    ...{ setWhen: drawer.setWhen, change: drawer.change, remove: drawer.remove },
    ...{ save, saving, problem },
    start: (wanted) => {
      setPlace(wanted);
      goTo('ways')();
    },
    toPlaces: leaveFor('place'),
    toWays: leaveFor('ways'),
    oneAtATime: () => {
      setByHand(true);
      setStep('check');
    },
    add: (typed) => drawer.add([typedLine(typed)]),
  };
}
