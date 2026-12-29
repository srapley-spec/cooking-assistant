import { useState } from 'preact/hooks';
import type { RecipeCooked } from '../library/use-cooked.ts';
import { useSaving } from '../loading/use-saving.ts';
import { Button } from './button.tsx';
import { CookedBox, MadeUp } from './cooked-box.tsx';
import { Notice } from './notice.tsx';

/** What a recipe said about itself when it was drawn. */
export interface CookedRecipe {
  id: string;
  madeUp: boolean;
}

interface CookedLineProps {
  recipe: CookedRecipe;
  /** Null while it is not known which are cooked. */
  on: RecipeCooked | null;
}

function Changeable({ recipe: { id, madeUp }, on }: { recipe: CookedRecipe; on: RecipeCooked }) {
  /** What the last tap marked, which is what undoing it puts back. */
  const [marked, setMarked] = useState<string[] | null>(null);
  const { saving, problem, run } = useSaving();
  const cooked = on.isCooked(id);
  const change = () =>
    void run(async () => {
      if (cooked) await on.notCooked(id, marked ?? [id]);
      setMarked(cooked ? null : await on.cooked(id));
    });

  const action = marked ? 'Undo' : 'Change to not cooked yet';
  const news = saving ? 'Saving…' : cooked && marked ? 'Marked as cooked just now.' : undefined;
  return (
    <>
      <CookedBox cooked={cooked} madeUp={madeUp} news={news}>
        {/* One button throughout, never switched off, so that the keyboard stays where it was. */}
        <Button kind={cooked && !marked ? 'quiet' : 'secondary'} onPress={change}>
          {cooked ? action : 'We’ve cooked it'}
        </Button>
      </CookedBox>
      <Notice>{problem}</Notice>
    </>
  );
}

/** Whether anybody here has cooked a recipe, and one tap to say so. Only somebody signed in is told. */
export function CookedLine({ recipe, on }: CookedLineProps) {
  if (!on) return recipe.madeUp ? <MadeUp /> : null;
  return <Changeable key={recipe.id} recipe={recipe} on={on} />;
}
