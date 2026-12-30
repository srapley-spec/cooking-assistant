import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { CookedMark } from '../../components/cooked-mark.tsx';
import { DishPicture } from '../../components/dish-picture.tsx';
import { RecipeDetails } from '../../components/recipe-details.tsx';
import { Caption, Label, SectionTitle } from '../../components/text.tsx';
import type { Marked } from '../../draft/draft-view.ts';
import type { DraftEditor } from '../../draft/use-draft-page.ts';
import type { DishLook } from '../../library/dish-look.ts';
import { tagsText } from '../../library/library-text.ts';
import type { RecipeViewModel } from '../../recipe/recipe-view-model.ts';

/** Only what is doubtful, so a recipe with nothing marked is read once and saved. */
function ToCheck({ marked }: { marked: Marked[] }) {
  if (marked.length === 0) return null;
  return (
    <Card tone="accent">
      <Label>Check these</Label>
      <ul class="recipe__gaps">
        {marked.map(({ path, text, why }) => (
          <li key={path}>
            {text}
            {why.map((reason) => (
              <Caption key={reason}>{reason}</Caption>
            ))}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function HowItIsSaved({ editor }: { editor: DraftEditor }) {
  const filed = tagsText(editor.filing);
  return (
    <Card>
      <p>
        {`Filed under: ${filed || 'nothing yet'}`}
        {filed && editor.isFilingSuggested && (
          <Caption>Suggested. Edit it if it does not fit.</Caption>
        )}
      </p>
      <p>
        Saved as <CookedMark cooked={editor.cooked} />
      </p>
    </Card>
  );
}

interface DraftCardProps {
  editor: DraftEditor;
  card: RecipeViewModel;
  /** The colour and tab it will have once saved. */
  filed: Pick<DishLook, 'tone' | 'meal'>;
  edit: () => void;
}

/** The draft drawn as the recipe it will be, with one way in to change it. */
export function DraftCard({ editor, card, filed, edit }: DraftCardProps) {
  return (
    <>
      <SectionTitle>{card.name}</SectionTitle>
      {/* Nobody has cooked it yet, so any photo there is shows a page, or another dish. */}
      <DishPicture look={{ photo: null, found: null, ...filed }} shape="card" />
      <ToCheck marked={editor.view.marked} />
      <RecipeDetails recipe={card} />
      <HowItIsSaved editor={editor} />
      <Button onPress={edit}>Edit the recipe</Button>
    </>
  );
}
