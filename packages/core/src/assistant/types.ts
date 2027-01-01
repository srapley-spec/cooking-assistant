/** What the in-app assistant, drafts, proposals and the debrief send (docs/interfaces.md section 2). */
import type { Heart } from '../library/up-next.ts';
import type { ReadFrozenThing } from '../freezer/types.ts';
import type { ApiErrorBody, CONTRACT_VERSION } from '../api-error.ts';
import type { HowMuchWanted } from './how-much.ts';
import type { MealIdea, Said } from './conversation.ts';
import type { Adaptation, Coming, CookRecord, Recipe, Target } from '../types.ts';

export type { Heart };

interface Versioned {
  v: typeof CONTRACT_VERSION;
}

export interface JpegImage {
  type: 'image/jpeg';
  /** Base64. */
  data: string;
}

/** What each job needs to know besides the person's words. */
export interface AssistantJobs {
  adjust: { plan: string };
  /** The draft as it stands on the screen, with what was corrected by hand. */
  'change-draft': { draft: string; revision?: number | undefined } & DraftContent;
  'change-recipe': { recipe: string };
  /** `notes` is what the person wants changed or remembered, to be worked into the recipe. */
  capture: { link?: string; notes?: string };
  debrief: { cook: string };
  /**
   * Who will eat it. Without it, what anybody listed cannot have is left out. `howMuch` is what the
   * person said it should make: the app always asks, and a recipe that does not fit is refused.
   */
  invent: { coming?: Coming; said?: Said[]; howMuch?: HowMuchWanted };
  /** `said` is the conversation before this message, oldest first. */
  ideas: { coming?: Coming; said?: Said[] };
  'ask-step': { step: string } & ({ plan: string } | { cook: string });
  /** Needs nothing: the person has already said which drawer. */
  'list-freezer': Record<string, never>;
  preference: Record<string, never>;
}

export type AssistantJob = keyof AssistantJobs;

export interface AssistantRequest<J extends AssistantJob = AssistantJob> {
  job: J;
  text: string;
  context?: AssistantJobs[J];
  /** One photo. Send this or `images`, never both. */
  image?: JpegImage;
  /** Several photos of one recipe, in reading order, or of one drawer. */
  images?: JpegImage[];
}

export type ProposalStatus = 'waiting' | 'accepted' | 'rejected' | 'out-of-date';

/** A change the assistant suggests. It does nothing until a person accepts it. */
export interface Proposal {
  id: string;
  status: ProposalStatus;
  /**
   * What accepting it changes: this meal, a recipe, how someone likes things, the cook's feedback,
   * or whose picture is whose.
   */
  kind: 'meal' | 'recipe' | 'preference' | 'feedback' | 'faces';
  title: string;
  /** Null when it is about a person. */
  target: Target | null;
  /** Ready to show. Empty when there was nothing before, or when nothing is left after. */
  before: string;
  after: string;
  reason: string;
  /** What to look at before accepting it, such as the other dishes it would change. */
  cautions?: string[];
  /** Whose opinion it is, for feedback. Show it: it may not be who is asked to accept it. */
  by?: string;
  from: 'app' | 'voice';
  at: string;
  plan?: string;
  cook?: string;
  change?: Pick<Adaptation, 'recipe' | 'path' | 'value'>;
  /** Made up, because no model is connected. */
  example?: boolean;
}

/** Exactly one of `proposals`, `draft`, `answer` and `frozen` is present, by job. `ideas` come with an `answer`. */
export interface AssistantReply extends Versioned {
  proposals?: Proposal[];
  draft?: { id: string };
  answer?: string;
  ideas?: MealIdea[];
  /** What was read at the freezer, to be checked. Nothing of it is stored. */
  frozen?: ReadFrozenThing[];
  usage: { spent: number; cap: number; currency: string };
  example?: boolean;
}

/** What a request answers with when the job is done in the background. */
export interface WorkStarted extends Versioned {
  work: { id: string };
}

interface WorkAsked {
  id: string;
  job: AssistantJob;
  /** What was asked, in a few words, for a list. */
  asked: string;
  at: string;
}

/** Something asked of the assistant in the background, and what came of it. */
export type Work = WorkAsked &
  (
    | { state: 'working' }
    | { state: 'done'; reply: Omit<AssistantReply, 'v' | 'usage'> }
    | { state: 'failed'; problem: ApiErrorBody['error'] }
  );

/** Something in a draft to check against the source. */
export interface DraftFlag {
  /** Where, written as in a plan's adaptations. */
  path: string;
  text: string;
}

export interface DraftSummary {
  id: string;
  kind: 'recipe';
  summary: string;
  flags: DraftFlag[];
  at: string;
  example?: boolean;
}

/** What confirming a draft saves: the recipe, and any new recipes that are parts of it. */
export interface DraftContent {
  recipe: Recipe;
  parts: Recipe[];
}

/** What the assistant last changed in a draft because a person asked. */
export interface DraftChanged {
  /** The person's own words. */
  asked: string;
  changes: Pick<Proposal, 'title' | 'before' | 'after' | 'reason'>[];
}

export interface Draft extends Versioned, DraftSummary, DraftContent {
  /** Goes up each time it is changed here, so that a change made elsewhere is noticed. */
  revision?: number;
  /** What has been said about it since it was written, oldest first. */
  said?: Said[];
  /** How much the person said it should make, when they asked for it. */
  howMuch?: HowMuchWanted;
  /** Until it is put back. */
  changed?: DraftChanged;
  /** Who it was made for, when somebody said. Otherwise it is whoever usually eats here. */
  eating?: Coming;
  /** `images` holds every photo, in reading order. `image` is the first of them. */
  source?: {
    link?: string;
    text?: string;
    /** The person's own notes, given with the source for the assistant to work in. */
    notes?: string;
    image?: JpegImage;
    images?: JpegImage[];
  };
}

export type Verdict = 'keep' | 'change' | 'note';

export interface NewFeedback {
  by: string;
  target: Target;
  text: string;
  verdict: Verdict;
}

export interface Feedback extends Omit<NewFeedback, 'target'> {
  id: string;
  /** Null for a note about the cook as a whole. */
  target: Target | null;
  cook: string;
  at: string;
}

export interface FoodPhoto {
  id: string;
  /** Needs the sign-in header, so it cannot be used as an image address. */
  url: string;
  target: Target;
  caption?: string;
  cook?: string;
}

/** Where one of the household's photos is. Both need the sign-in header. */
export interface StoredPhoto {
  id: string;
  url: string;
  /** A small copy, for a list. */
  small: string;
}

/** The photos of each dish, by recipe id, newest first. Private, so never in the recipe itself. */
export type DishPhotos = Readonly<Record<string, readonly StoredPhoto[]>>;

/** Everything the debrief shows about one cook. */
export interface Debrief extends Versioned {
  cook: {
    id: string;
    name: string;
    date: string;
    menu?: string;
    /** The dishes, in the order of the meal. */
    dishes: string[];
    finished: boolean;
    published: boolean;
  };
  feedback: Feedback[];
  photos: FoodPhoto[];
  gaps: { about?: string; text: string }[];
}

/** A cook that has ended and has no public record yet. */
export interface UnpublishedCook {
  id: string;
  /** Missing when neither its plan nor its menu has one. */
  name?: string;
  finishedAt: string;
}

/** A meal that was cooked and kept. It is private, whether or not it also has a public record. */
export interface SavedCook {
  id: string;
  /** Missing when neither its plan nor its menu has one. */
  name?: string;
  /** The day of the meal. */
  date: string;
  finishedAt: string;
}

/** What a person agrees to make public. Times, temperatures and counts always are. */
export interface PublishChoice {
  notes: boolean;
  feedback: boolean;
  photos: string[];
}

/** The public record as it would be, and what to send back to publish exactly that. */
export interface RecordPreview {
  record: CookRecord;
  fingerprint: string;
}

export interface PublishRequest extends PublishChoice {
  /** From the preview. If the record would be different by now, nothing is published. */
  fingerprint: string;
}
