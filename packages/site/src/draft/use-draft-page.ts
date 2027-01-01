import {
  filedAs,
  filingOf,
  type Categories,
  type Draft,
  type DraftChanged,
  type DraftContent,
  type Filing,
  type Problem,
  type Recipe,
  type RecipeMap,
  type Said,
} from '@cooking-assistant/core';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type StateUpdater,
} from 'preact/hooks';
import { confirmDraft, getDraft, rejectDraft } from '../api/assistant.ts';
import { ApiFailure } from '../api/client.ts';
import type { ProblemWords } from '../loading/problem-text.ts';
import { useLoaded, type Loading } from '../loading/use-loaded.ts';
import { useSaving } from '../loading/use-saving.ts';
import { useServices } from '../services.ts';
import type { DraftField } from './draft-fields.ts';
import { toDraftView, type DraftView } from './draft-view.ts';
import {
  addIngredient,
  applyTyped,
  checkedFor,
  recipeAt,
  uncheckedAgain,
  isRead,
  removeIngredient,
  removeWay,
  withoutFieldsOf,
  withoutWayFields,
  type TypedFields,
  type Where,
} from './edit-draft.ts';

/** A name is refused as the id it makes, which means nothing to a person. */
const PROBLEMS: ProblemWords = {
  conflict: (said) =>
    said.startsWith('There is already')
      ? 'There is already a recipe with this name. Change the name and save again.'
      : said,
  offline:
    'No answer came back, so it may have been saved. Look in Drafts to check before trying again.',
  invalid: 'It cannot be saved yet. What to put right is marked below.',
  unavailable: 'The recipe store is not set up yet. The draft is still here.',
};

export interface DraftEditor {
  view: DraftView;
  /** The draft as it stands with every change so far, which is what Save sends. */
  content: DraftContent;
  /** What a field shows: what was typed, or what the draft says. */
  textOf: (field: DraftField) => string;
  type: (field: DraftField, text: string) => void;
  problemWith: (field: DraftField) => string | undefined;
  add: (where: Where, item: string) => void;
  remove: (where: Where, id: string) => void;
  /** Takes off how it can be made without an allergen. */
  removeWay: (where: Where, allergen: string) => void;
  filing: Filing;
  file: (filing: Filing) => void;
  /** Whoever read the recipe filed it already, and nobody has agreed to that yet. */
  isFilingSuggested: boolean;
  /** A person's word that one recipe of the draft is free of an allergen, or not after all. */
  declareFree: (where: Where, allergen: string, on: boolean, foods?: string[]) => void;
  recipeAt: (where: Where) => Recipe | undefined;
  /** The person's word that they cook it already. */
  cooked: boolean;
  setCooked: (cooked: boolean) => void;
  save: () => void;
  /** The last try to save was turned down, and what to put right is marked on its lines. */
  refused: boolean;
  /** Something typed cannot be used as it is, which is said on its line. */
  wrong: boolean;
  canSave: boolean;
  /** Made up, because no model is connected. It can be looked at and thrown away. */
  example: boolean;
  throwAway: () => void;
  saving: boolean;
  problem: string | null;
  /** What the assistant last changed when asked to. */
  changed: DraftChanged | undefined;
  /** What has been said about it, oldest first. */
  said: Said[];
  /** Shows what was said when nothing was changed, and leaves what was typed in the draft alone. */
  hear: (said: Said[]) => void;
  /** Which change of it this is, so that one made elsewhere since is not written over. */
  revision: number | undefined;
  /** Shows a newer draft in place of this one and of whatever was typed in it. */
  take: (newer: Draft) => void;
}

export type DraftOutcome = { kind: 'saved'; recipe: string } | { kind: 'thrown-away' };

/** Lines that come and go. What was typed on a line goes with it. */
const puttingInAndOut = (
  setContent: Dispatch<StateUpdater<DraftContent>>,
  setTyped: Dispatch<StateUpdater<TypedFields>>,
): Pick<DraftEditor, 'add' | 'remove' | 'removeWay'> => ({
  add: (where, item) => setContent((was) => addIngredient(was, where, item)),
  remove: (where, id) => {
    setContent((was) => removeIngredient(was, where, id));
    setTyped((was) => withoutFieldsOf(was, where, id));
  },
  removeWay: (where, allergen) => {
    setContent((was) => removeWay(was, where, allergen));
    setTyped((was) => withoutWayFields(was, where));
  },
});

/** One list, so that a page can tell when it is another. */
const NOTHING_SAID: Said[] = [];

const contentOf = ({ recipe, parts }: Draft): DraftContent => ({ recipe, parts });
const isFiled = (recipe: Recipe): boolean =>
  Object.values(filingOf(recipe)).some((names) => names.length > 0);

/** The draft with everything typed so far, and how it reads. */
function useEdited(
  content: DraftContent,
  typed: TypedFields,
  { flags, refused }: Pick<Draft, 'flags'> & { refused: Problem[] },
) {
  const edited = useMemo(() => applyTyped(content, typed), [content, typed]);
  const view = useMemo(() => toDraftView(edited.content, flags, refused), [edited, flags, refused]);
  return { edited, view };
}

/** Keeps what the person has changed, and saves it only when they say so. */
export function useDraftEditor(draft: Draft, finish: (how: DraftOutcome) => void): DraftEditor {
  const { api } = useServices();
  const [content, setContent] = useState<DraftContent>(() => contentOf(draft));
  const [{ flags, changed, revision, said = NOTHING_SAID }, setStored] = useState(draft);
  const [typed, setTyped] = useState<TypedFields>({});
  const [refused, setRefused] = useState<Problem[]>([]);
  const [cooked, setCooked] = useState(false);
  const { saving, problem, run } = useSaving(undefined, PROBLEMS);

  const { edited, view } = useEdited(content, typed, { flags, refused });
  const wrong = Object.keys(edited.problems).length > 0;

  const save = () =>
    void run(async () => {
      setRefused([]);
      try {
        const recipe = await confirmDraft(api, draft.id, { ...edited.content, cooked, revision });
        finish({ kind: 'saved', recipe });
      } catch (error) {
        if (error instanceof ApiFailure) setRefused(error.details);
        throw error;
      }
    });

  return {
    view,
    content: edited.content,
    textOf: ({ path, value }) => typed[path]?.text ?? value,
    type: ({ path, kind }, text) => {
      setTyped((all) => ({ ...all, [path]: { kind, text } }));
      if (isRead(path)) setContent(uncheckedAgain);
    },
    problemWith: ({ path }) => edited.problems[path],
    ...puttingInAndOut(setContent, setTyped),
    filing: filingOf(edited.content.recipe),
    file: (filing) => setContent((was) => ({ ...was, recipe: filedAs(was.recipe, filing) })),
    isFilingSuggested: isFiled(draft.recipe),
    declareFree: (where, allergen, on, foods) =>
      setContent((was) => checkedFor(was, where, allergen, on, foods)),
    recipeAt: (where) => recipeAt(edited.content, where),
    cooked,
    setCooked,
    save,
    refused: refused.length > 0,
    wrong,
    example: draft.example ?? false,
    canSave: !saving && !draft.example && !wrong,
    throwAway: () =>
      void run(async () => {
        await rejectDraft(api, draft.id);
        finish({ kind: 'thrown-away' });
      }),
    ...{ saving, problem },
    ...{ changed, revision, said },
    hear: (all) => setStored((was) => ({ ...was, said: all })),
    take: (newer) => {
      setContent(contentOf(newer));
      setStored(newer);
      setTyped({});
      setRefused([]);
    },
  };
}

interface ToCheck {
  draft: Draft;
  categories: Categories;
  /** Every saved recipe, because a draft may use one as a part. */
  saved: RecipeMap;
}

export interface DraftPage {
  loading: Loading<ToCheck>;
  outcome: DraftOutcome | null;
  finish: (how: DraftOutcome) => void;
}

export function useDraftPage(id: string): DraftPage {
  const { api, loadCatalogue } = useServices();
  const load = useCallback(async (): Promise<ToCheck> => {
    const [draft, { categories, recipes }] = await Promise.all([
      getDraft(api, id),
      loadCatalogue(),
    ]);
    return { draft, categories, saved: recipes };
  }, [api, loadCatalogue, id]);
  const [outcome, setOutcome] = useState<DraftOutcome | null>(null);
  // What the draft became is at the top of the page, and the button that did it is at the bottom.
  useEffect(() => {
    if (outcome) scrollTo({ top: 0 });
  }, [outcome]);
  return {
    loading: useLoaded(load),
    outcome,
    finish: setOutcome,
  };
}
