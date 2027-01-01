import type { Categories, Draft, RecipeMap } from '@cooking-assistant/core';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { AddIngredient } from '../../components/add-ingredient.tsx';
import { AllergenChecks } from '../../components/allergen-checks.tsx';
import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { CookedMark, cookedText } from '../../components/cooked-mark.tsx';
import { DraftLineRow } from '../../components/draft-line.tsx';
import { FilingChoices } from '../../components/filing-choices.tsx';
import { Held, Section, SideBySide } from '../../components/layout.tsx';
import { Notice } from '../../components/notice.tsx';
import { ReadablePhotos } from '../../components/readable-photos.tsx';
import { Rows } from '../../components/rows.tsx';
import { SureButton } from '../../components/sure-button.tsx';
import { TalkItOver } from '../../components/talk-it-over.tsx';
import { Caption, Label, SectionTitle } from '../../components/text.tsx';
import { toDraftCard } from '../../draft/draft-card-view.ts';
import { toDraftSource, type DraftRecipe, type DraftSource } from '../../draft/draft-view.ts';
import { useDraftEditor, type DraftEditor, type DraftPage } from '../../draft/use-draft-page.ts';
import { useDraftChange } from '../../draft/use-draft-change.ts';
import { filedAs } from '../../library/dish-look.ts';
import { DraftCard } from './draft-card.tsx';

/** What the person asked for beside the source, so that they can see it was done. */
function YourNotes({ asked }: { asked: string | undefined }) {
  if (!asked) return null;
  return (
    <>
      <Label>Your notes</Label>
      <p>{asked}</p>
      <Caption>Worked into the recipe. Each line they changed is marked “Your note”.</Caption>
    </>
  );
}

function Source({ source }: { source: DraftSource }) {
  const { title, link, text, asked, images, notes } = source;
  return (
    <Card tone="accent">
      <Label>{title}</Label>
      {link && (
        <a class="text-link" href={link} target="_blank" rel="noreferrer">
          The page it came from
        </a>
      )}
      {text && <p>{text}</p>}
      {images.length > 0 && <ReadablePhotos images={images} />}
      <YourNotes asked={asked} />
      {notes.map((note) => (
        <Caption key={note}>{note}</Caption>
      ))}
    </Card>
  );
}

function Filing({ editor, categories }: { editor: DraftEditor; categories: Categories }) {
  return (
    <Card>
      <FilingChoices categories={categories} filing={editor.filing} onChange={editor.file} />
      {editor.isFilingSuggested && (
        <Caption>What is ticked was suggested. Change anything that does not fit.</Caption>
      )}
    </Card>
  );
}

const COOKED = [
  { id: 'no', label: cookedText(false) },
  { id: 'yes', label: 'We already cook this' },
] as const;

function CookedBefore({ editor: { cooked, setCooked } }: { editor: DraftEditor }) {
  return (
    <>
      <Choices
        label="Have you cooked this before?"
        options={COOKED}
        selected={cooked ? 'yes' : 'no'}
        onSelect={(id) => setCooked(id === 'yes')}
      />
      <p>
        It will be saved as <CookedMark cooked={cooked} />
      </p>
    </>
  );
}

interface DecideProps {
  editor: DraftEditor;
  source: DraftSource;
  /** Whether the form is open, which is where the questions about the recipe are asked. */
  editing: boolean;
}

/** Why Save is off, said where the lines that say it are out of sight. */
function TypedWrong({ editor, editing }: { editor: DraftEditor; editing: boolean }) {
  if (editing || !editor.wrong) return null;
  return <Caption>Something typed cannot be used yet. Edit the recipe to put it right.</Caption>;
}

function Decide({ editor, source, editing }: DecideProps) {
  return (
    <Section>
      {editing && source.maybeCooked && <CookedBefore editor={editor} />}
      <Notice>{editor.problem}</Notice>
      <TypedWrong editor={editor} editing={editing} />
      <Button kind="primary" disabled={!editor.canSave} onPress={editor.save}>
        {source.save}
      </Button>
      {editor.example && <Caption>This is an example, so it cannot be saved.</Caption>}
      <SureButton
        warning="This draft will be gone for good."
        yes="Throw it away"
        no="Keep it"
        onSure={editor.throwAway}
        disabled={editor.saving}
      >
        Throw this draft away
      </SureButton>
      <Caption>Saved recipes are public. Leave out anything about people.</Caption>
    </Section>
  );
}

interface RecipeLinesProps {
  recipe: DraftRecipe;
  editor: DraftEditor;
  ask: (words: string) => void;
}

function RecipeLines({ recipe, editor, ask }: RecipeLinesProps) {
  const { where, about, ingredients, steps, ways } = recipe;
  return (
    <Section>
      <SectionTitle>{about.text}</SectionTitle>
      <Card rows>
        <Rows>
          <DraftLineRow line={about} on={editor} />
        </Rows>
      </Card>
      <Label>Ingredients</Label>
      <Card rows>
        <Rows>
          {ingredients.map((line) => (
            <DraftLineRow
              key={line.path}
              line={line}
              on={editor}
              remove={() => editor.remove(where, line.id)}
            />
          ))}
        </Rows>
      </Card>
      <AddIngredient add={(item) => editor.add(where, item)} ask={ask} />
      <AllergenChecks
        recipe={editor.recipeAt(where)}
        onDeclare={(allergen, on, foods) => editor.declareFree(where, allergen, on, foods)}
      />
      {ways.length > 0 && (
        <Card rows>
          <Rows>
            {ways.map((line) => (
              <DraftLineRow
                key={line.path}
                line={line}
                on={editor}
                remove={() => editor.removeWay(where, line.id)}
              />
            ))}
          </Rows>
        </Card>
      )}
      <Label>Method</Label>
      <Card rows>
        <Rows>
          {steps.map((line) => (
            <DraftLineRow key={line.path} line={line} on={editor} />
          ))}
        </Rows>
      </Card>
    </Section>
  );
}

/** Every line with its own way to change it, for whoever wants more than reading it. */
function AsForm({ editor, categories, close, ask }: FormProps) {
  return (
    <>
      {close && <Button onPress={close}>Show it as the recipe</Button>}
      {editor.view.recipes.map((recipe) => (
        <RecipeLines key={recipe.where} recipe={recipe} editor={editor} ask={ask} />
      ))}
      <Filing editor={editor} categories={categories} />
    </>
  );
}

interface FormProps extends Pick<RecipeLinesProps, 'editor' | 'ask'> {
  categories: Categories;
  /** Null when it cannot be drawn as the recipe. */
  close: (() => void) | null;
}

interface CheckDraftProps {
  draft: Draft;
  categories: Categories;
  saved: RecipeMap;
  finish: DraftPage['finish'];
}

/** Whether every line is open to change: when asked for, and when it cannot be shown otherwise. */
function useRows(refused: boolean, hasCard: boolean) {
  const [asked, setAsked] = useState(false);
  // What stops it being saved is marked on the lines, so they are shown, and they stay open.
  useEffect(() => {
    if (refused) setAsked(true);
  }, [refused]);
  return {
    editing: asked || !hasCard,
    open: () => setAsked(true),
    close: hasCard ? () => setAsked(false) : null,
  };
}

/**
 * The draft beside where it came from. It opens as the recipe it will be, with what is doubtful
 * picked out and one button to save it. Editing opens every line.
 */
export function CheckDraft({ draft, categories, saved, finish }: CheckDraftProps) {
  const editor = useDraftEditor(draft, finish);
  const source = toDraftSource(draft);
  const card = useMemo(() => toDraftCard(editor.content, saved), [editor.content, saved]);
  const rows = useRows(editor.refused, card !== null);
  const editing = rows.editing;
  const change = useDraftChange(draft.id, editor);
  return (
    <SideBySide
      first={
        <>
          <Source source={source} />
          <Caption>{editor.view.toCheck}</Caption>
          <Notice>{editor.view.general.join(' ')}</Notice>
        </>
      }
      second={
        <>
          <Button onPress={change.goToTalk}>Ask about it or change something</Button>
          <Held held={change.busy}>
            {card && !editing ? (
              <DraftCard
                editor={editor}
                card={card}
                filed={filedAs({ categories }, editor.content.recipe)}
                edit={rows.open}
              />
            ) : (
              <AsForm
                editor={editor}
                categories={categories}
                close={rows.close}
                ask={change.conversation.ask}
              />
            )}
          </Held>
          <TalkItOver change={change} />
          <Held held={change.busy}>
            <Decide editor={editor} source={source} editing={editing} />
          </Held>
        </>
      }
    />
  );
}
