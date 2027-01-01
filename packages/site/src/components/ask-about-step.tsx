import type { AssistantJobs } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { useAssistant } from '../assistant/use-assistant.ts';
import { AssistantCard } from './assistant-card.tsx';
import { Button } from './button.tsx';

const NO_ANSWER = 'It had no answer. Try asking another way.';

/** A question about one step of a meal, answered in place. It changes nothing. */
export function AskAboutStep({ about }: { about: AssistantJobs['ask-step'] }) {
  const conversation = useAssistant({
    job: 'ask-step',
    context: () => about,
    inWords: ({ answer }) => answer ?? NO_ANSWER,
  });
  return (
    <AssistantCard
      {...conversation}
      title="Ask about this step"
      placeholder="For example: how will I know it is done?"
      has="It already has the recipe, this step and your kitchen list."
    />
  );
}

/** The same question, offered on the step itself: closed until somebody wants it. */
export function AskHere({ about, text }: { about: AssistantJobs['ask-step']; text: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <AskAboutStep about={about} />;
  return (
    <Button kind="quiet" cook label={`Ask about this step: ${text}`} onPress={() => setOpen(true)}>
      Ask about this step
    </Button>
  );
}
