import { useEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Caption, CardTitle } from '../../components/text.tsx';
import type { CookPage } from '../../cook/use-cook-page.ts';

const MEAL = {
  kept: 'It goes into your cooked meals, with its times and temperatures. Add to it or change it whenever you like.',
  gone: 'For a test or a false start. It is taken out of the app.',
};
/** Each tick of prep went to the plan as it was made, so it is there whichever way this ends. */
const PREP = {
  kept: 'What you ticked stays ticked on the plan.',
  gone: 'The prep is taken out of the app. What you ticked stays ticked on the plan.',
};

interface Props {
  page: CookPage;
  /** Prep alone is no meal, so saving it keeps only what was ticked. */
  isMeal: boolean;
}

/** The end of a cook is one question: keep it or not. Anything else about it can be said later. */
export function Finish({ page, isMeal }: Props) {
  const [asking, setAsking] = useState(false);
  const words = isMeal ? MEAL : PREP;
  const question = useRef<HTMLDivElement>(null);
  // The button is at the foot of the page, so the question would open below what is in sight.
  useEffect(() => {
    if (asking) question.current?.scrollIntoView({ block: 'center' });
  }, [asking]);
  if (!asking) {
    return (
      <Button cook onPress={() => setAsking(true)}>
        Finish the cook
      </Button>
    );
  }
  return (
    <div ref={question}>
      <Card>
        <CardTitle>Finish the cook?</CardTitle>
        <Caption>Timers and alerts stop either way.</Caption>
        <Button kind="primary" cook disabled={page.saving} onPress={page.finish}>
          Save it
        </Button>
        <Caption>{words.kept}</Caption>
        <Button cook disabled={page.saving} onPress={page.discard}>
          Delete it
        </Button>
        <Caption>{words.gone}</Caption>
        <Button cook onPress={() => setAsking(false)}>
          Not yet, keep cooking
        </Button>
      </Card>
    </div>
  );
}
