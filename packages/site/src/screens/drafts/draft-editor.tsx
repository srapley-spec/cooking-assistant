import type { Categories, Draft } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { AllergenChecks } from '../../components/allergen-checks.tsx';
import { AddLine } from '../../components/add-line.tsx';
import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { CookedMark, cookedText } from '../../components/cooked-mark.tsx';
import { DraftLineRow } from '../../components/draft-line.tsx';
import { FilingChoices } from '../../components/filing-choices.tsx';
import { Section, SideBySide } from '../../components/layout.tsx';
import { Notice } from '../../components/notice.tsx';
import { ReadablePhotos } from '../../components/readable-photos.tsx';
import { Rows } from '../../components/rows.tsx';
import { SureButton } from '../../components/sure-button.tsx';
import { Caption, Label, SectionTitle } from '../../components/text.tsx';
import { toDraftSource, type DraftRecipe, type DraftSource } from '../../draft/draft-view.ts';
import { useDraftEditor, type DraftEditor, type DraftPage } from '../../draft/use-draft-page.ts';
import { DraftCard } from './draft-card.tsx';

function Source({ source: { title, link, text, images, notes } }: { source: DraftSource }) {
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

function Decide({ editor, source, editing }: DecideProps) {
  return (
    <Section>
      {editing && source.maybeCooked && <CookedBefore editor={editor} />}
      <Notice>{editor.problem}</Notice>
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

function RecipeLines({ recipe, editor }: { recipe: DraftRecipe; editor: DraftEditor }) {
  const { where, about, ingredients, steps } = recipe;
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
      <AddLine
        label="Something missing? Name the ingredient, then change its quantity above."
        action="Add ingredient"
        onAdd={(item) => {
          editor.add(where, item);
          return true;
        }}
      />
      <AllergenChecks
        recipe={editor.recipeAt(where)}
        onDeclare={(allergen, on, foods) => editor.declareFree(where, allergen, on, foods)}
      />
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
function AsForm({ editor, categories, close }: FormProps) {
  return (
    <>
      <Button onPress={close}>Show it as the recipe</Button>
      {editor.view.recipes.map((recipe) => (
        <RecipeLines key={recipe.where} recipe={recipe} editor={editor} />
      ))}
      <Filing editor={editor} categories={categories} />
    </>
  );
}

interface FormProps {
  editor: DraftEditor;
  categories: Categories;
  close: () => void;
}

interface CheckDraftProps {
  draft: Draft;
  categories: Categories;
  finish: DraftPage['finish'];
}

/**
 * The draft beside where it came from. It opens as the recipe it will be, with what is doubtful
 * picked out and one button to save it. Editing opens every line.
 */
export function CheckDraft({ draft, categories, finish }: CheckDraftProps) {
  const editor = useDraftEditor(draft, finish);
  const source = toDraftSource(draft);
  const [asked, setEditing] = useState(false);
  // What stops it being saved is marked on the lines, so they are shown.
  const editing = asked || editor.refused;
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
          {editing ? (
            <AsForm editor={editor} categories={categories} close={() => setEditing(false)} />
          ) : (
            <DraftCard editor={editor} edit={() => setEditing(true)} />
          )}
          <Decide editor={editor} source={source} editing={editing} />
        </>
      }
    />
  );
}
