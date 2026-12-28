import { Button } from '../../components/button.tsx';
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
  if (choices.finished) {
    return (
      <Button cook onPress={() => page.mark(choices, 'undo')}>
        Not done after all
      </Button>
    );
  }
  return (
    <>
      <Button kind="primary" cook onPress={() => page.mark(choices, 'done')}>
        Mark as done
      </Button>
      <MoreTime choices={choices} page={page} />
      <Button cook onPress={() => page.mark(choices, 'skipped')}>
        Skip
      </Button>
    </>
  );
}
