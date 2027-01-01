import { useState } from 'preact/hooks';
import { AddLine } from './add-line.tsx';
import { Button } from './button.tsx';
import { Card } from './card.tsx';
import { readsAsRequest } from '../draft/reads-as-request.ts';

interface AddIngredientProps {
  add: (item: string) => void;
  /** Passes on words that say what to change. */
  ask: (words: string) => void;
}

/** Adds one ingredient by name. Words that say what to change are offered to the assistant. */
export function AddIngredient({ add, ask }: AddIngredientProps) {
  const [request, setRequest] = useState<string | null>(null);
  /** A new key empties the box, once what was in it has been dealt with. */
  const [round, setRound] = useState(0);
  const settle = (how: (words: string) => void) => {
    if (request === null) return;
    how(request);
    setRequest(null);
    setRound((was) => was + 1);
  };
  return (
    <>
      <AddLine
        key={round}
        label="Something missing? Name one ingredient, then change its quantity above."
        action="Add ingredient"
        onAdd={(words) => {
          const isRequest = readsAsRequest(words);
          setRequest(isRequest ? words : null);
          if (!isRequest) add(words);
          return !isRequest;
        }}
      />
      <div role="status">
        {request !== null && (
          <Card tone="planned">
            <p>{`“${request}” reads like something to change, not the name of an ingredient.`}</p>
            <Button kind="primary" onPress={() => settle(ask)}>
              Ask for this change
            </Button>
            <Button onPress={() => settle(add)}>Add it as an ingredient</Button>
          </Card>
        )}
      </div>
    </>
  );
}
