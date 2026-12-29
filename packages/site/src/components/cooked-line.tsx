import { useState } from 'preact/hooks';
import type { RecipeCooked } from '../library/use-cooked.ts';
import { useSaving } from '../loading/use-saving.ts';
import { Notice } from './notice.tsx';
import { SureButton } from './sure-button.tsx';

function NotYet({ id, cooked, onDone }: { id: string; cooked: RecipeCooked; onDone: () => void }) {
  const { saving, problem, run } = useSaving();
  const save = async () => {
    if (await run(() => cooked.cooked(id))) onDone();
  };
  return (
    <>
      <p>This recipe was made up, and nobody has cooked it yet.</p>
      <Notice>{problem}</Notice>
      <SureButton
        warning="This takes “Not cooked yet” off the recipe for good."
        yes="Yes, we’ve cooked it"
        no="Not yet"
        disabled={saving}
        onSure={() => void save()}
      >
        We’ve cooked it
      </SureButton>
    </>
  );
}

/** Only for a made-up recipe, until somebody says they have cooked it. */
export function CookedLine({ id, cooked }: { id: string; cooked: RecipeCooked }) {
  const [done, setDone] = useState(false);
  return (
    <>
      {cooked.isUntested(id) && <NotYet id={id} cooked={cooked} onDone={() => setDone(true)} />}
      <div role="status">{done && <p>Marked as cooked.</p>}</div>
    </>
  );
}
