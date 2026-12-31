import type { Face, Feedback, Preference, Proposal, Target } from '@cooking-assistant/core';

/** A new value at one place in one recipe. */
export interface ValueChange {
  recipe: string;
  path: string;
  value: unknown;
}

export interface MealChange extends ValueChange {
  kind: 'meal';
  plan: string;
}

export interface RecipeChange extends ValueChange {
  kind: 'recipe';
  cook?: string | undefined;
  /** The recipe that was open when it was asked for. The change can be to one of its parts. */
  askedOf?: string | undefined;
}

export interface PreferenceChange {
  kind: 'preference';
  preference: Pick<Preference, 'who' | 'option'> & { kind: string };
  /** A family or other group nobody has listed yet, and the ids of who is in it. It is added when this is accepted. */
  newGroup?: { name: string; members: string[] } | undefined;
}

export interface FeedbackChange extends Pick<Feedback, 'cook' | 'by' | 'text' | 'verdict'> {
  kind: 'feedback';
  /** Null for a note about the cook as a whole. */
  target: Target | null;
}

export interface FaceOf {
  /** As the person calls them. */
  name: string;
  face: Face;
}

/** Pictures for people who have not chosen one. No longer suggested; one can still be waiting. */
export interface FacesChange {
  kind: 'faces';
  faces: FaceOf[];
}

/** Everything an assistant can ask for. Each needs a person's yes. */
export type Change = MealChange | RecipeChange | PreferenceChange | FeedbackChange | FacesChange;

/** How a change reads on a screen, worked out here and never by the assistant. */
export type Shown = Pick<Proposal, 'title' | 'target' | 'before' | 'after'>;

export interface Origin {
  reason: string;
  from: Proposal['from'];
  isExample?: boolean;
}
