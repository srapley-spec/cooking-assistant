import { Button } from '../../components/button.tsx';
import { MarkButtons } from '../../components/mark-buttons.tsx';
import type { StepChoices } from '../../cook/timer-view.ts';
import type { CookPage } from '../../cook/use-cook-page.ts';

function MoreTime({ choices, page }: { choices: StepChoices; page: CookPage }) {
  const { id, moreTime } = choices;
  if (moreTime === null) return null;
  return (
    <Button cook disabled={page.saving} onPress={() => page.giveTime(id, moreTime)}>
      {`Give it ${moreTime} minutes from now`}
    </Button>
  );
}

/** What can be done about one step, the same wherever the step is shown. */
export function StepActions({ choices, page }: { choices: StepChoices; page: CookPage }) {
  return (
    <MarkButtons finished={choices.finished} onMark={(mark) => page.mark(choices, mark)}>
      <MoreTime choices={choices} page={page} />
    </MarkButtons>
  );
}
